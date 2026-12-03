//! In-memory pool workers block until their test releases an exact call.

use std::sync::{Arc, Mutex, mpsc};
use std::thread::{self, JoinHandle};

use unimock::{MockFn, Unimock, matching};

use crate::error::{Error, Result};
use crate::methods::{Call, ProcessCss};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::wire::MethodResult;
use crate::workers::{ClockMock, ControlMock, FactoryMock, Spawned, WorkerMock};

#[derive(Clone, Copy)]
pub(super) enum Outcome {
    Success,
    Failure,
    Panic,
}

pub(super) struct Harness {
    pub(super) pool: Arc<Pool>,
    pub(super) events: mpsc::Receiver<usize>,
    releases: Vec<mpsc::Sender<()>>,
}

impl Harness {
    pub(super) fn new(outcome: Outcome) -> Self {
        let (entered, events) = mpsc::channel();
        let (releases, receivers): (Vec<_>, Vec<_>) = (0..4)
            .map(|_| {
                let (send, receive) = mpsc::channel();
                (send, Mutex::new(receive))
            })
            .unzip();
        let receivers = Arc::new(receivers);
        let factory = Unimock::new(FactoryMock::spawn.each_call(matching!(_)).answers_arc(
            Arc::new(move |_, _| {
                let entered = entered.clone();
                let receivers = receivers.clone();
                let worker = Unimock::new((
                    WorkerMock::handshake
                        .some_call(matching!(_))
                        .returns(Ok(())),
                    WorkerMock::request
                        .each_call(matching!(_, _))
                        .answers_arc(Arc::new(move |_, request, _| {
                            let index = match &request.call {
                                Call::ProcessCss(params) => params.text.parse::<usize>().unwrap(),
                                Call::Hello(_) => 1,
                                call => panic!("unexpected test call {call:?}"),
                            };
                            entered.send(index).unwrap();
                            receivers[index].lock().unwrap().recv().unwrap();
                            match (index, outcome) {
                                (0, Outcome::Failure) => Err(Error::Unavailable {
                                    part: "injected call".into(),
                                }),
                                (0, Outcome::Panic) => panic!("injected call panic"),
                                _ => Ok(MethodResult::Empty),
                            }
                        })),
                    WorkerMock::resident_bytes
                        .each_call(matching!())
                        .answers(&|_| Ok(0)),
                    ControlMock::kill
                        .each_call(matching!())
                        .answers(&|_| Ok(())),
                    ControlMock::shutdown
                        .each_call(matching!())
                        .answers(&|_| Ok(())),
                    ControlMock::finish
                        .each_call(matching!(_))
                        .answers(&|_, _| Ok(())),
                ))
                .no_verify_in_drop();
                Ok(Spawned {
                    worker: Box::new(worker.clone()),
                    control: Arc::new(worker),
                })
            }),
        ));
        let pool = Arc::new(Pool::new(
            Arc::new(factory),
            Arc::new(
                Unimock::new(ClockMock::now_ms.each_call(matching!()).returns(100_u64))
                    .no_verify_in_drop(),
            ),
            Launch {
                capture_durability: false,
                node: "node".into(),
                entry: "sidecar.js".into(),
                repository: "/head".into(),
                version: "test".into(),
            },
            PoolOptions {
                size: 4.try_into().unwrap(),
                timeout_ms: None,
            },
        ));
        Self {
            pool,
            events,
            releases,
        }
    }

    pub(super) fn start(&self, index: usize, root: &str) -> JoinHandle<Result<MethodResult>> {
        self.start_call(Call::ProcessCss(ProcessCss {
            source_root: root.into(),
            context: format!("context-{index}"),
            repository_roots: Vec::new(),
            module_resolution: Default::default(),
            postcss: "postcss.mjs".into(),
            source_path: "style.css".into(),
            text: index.to_string(),
        }))
    }

    pub(super) fn start_call(&self, call: Call) -> JoinHandle<Result<MethodResult>> {
        let pool = self.pool.clone();
        thread::spawn(move || pool.request(call))
    }

    /// Wait for a root waiter or the expected number of slot tickets.
    pub(super) fn pending(&self, expected_tickets: u64) -> (usize, u64) {
        let mut state = self.pool.lock();
        while state.root_calls.waiting == 0 && state.ticket < expected_tickets {
            state = self.pool.ready.wait(state).unwrap();
        }
        (state.root_calls.waiting, state.ticket)
    }

    pub(super) fn release(&self, index: usize) {
        self.releases[index].send(()).unwrap();
    }

    pub(super) fn release_all(&self) {
        for release in &self.releases {
            let _ = release.send(());
        }
    }
}

impl Drop for Harness {
    fn drop(&mut self) {
        self.release_all();
    }
}
