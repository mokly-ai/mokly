//! Mocked process events and explicit gates avoid elapsed-time assertions.

use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use unimock::Unimock;

use super::process::{self, Fault, Mode};
use crate::bindings::Bindings;
use crate::error::Result;
use crate::methods::{Bundle, BundleRequest, Call, CssModules, ProcessCss, RenderPage};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::postcss_preparation::PostcssPreparation;
use crate::wire::MethodResult;

/// A request enters the queue long before this. The limit turns a lost request into a failure.
const ALLOWANCE: Duration = Duration::from_secs(10);

#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) enum Event {
    Spawn(usize, String),
    Hello(usize),
    Request(usize, String),
    Kill(usize),
    Reap(usize),
    Shutdown(usize),
    Unconfirmed(usize),
}

#[derive(Default)]
pub(super) struct Journal {
    events: Mutex<Vec<Event>>,
    /// The deadline of each wait for an exit.
    pub(super) deadlines: Mutex<Vec<u64>>,
    changed: Condvar,
}

impl Journal {
    pub(super) fn emit(&self, event: Event) {
        self.events.lock().unwrap().push(event);
        self.changed.notify_all();
    }

    pub(super) fn read(&self) -> Vec<Event> {
        self.events.lock().unwrap().clone()
    }
}

#[derive(Default)]
pub(super) struct Gate {
    state: Mutex<(bool, bool)>,
    changed: Condvar,
}

impl Gate {
    pub(super) fn block(&self) {
        let mut state = self.state.lock().unwrap();
        state.0 = true;
        self.changed.notify_all();
        while !state.1 {
            state = self.changed.wait(state).unwrap();
        }
    }

    pub(super) fn entered(&self) {
        let mut state = self.state.lock().unwrap();
        while !state.0 {
            state = self.changed.wait(state).unwrap();
        }
    }

    pub(super) fn open(&self) {
        self.state.lock().unwrap().1 = true;
        self.changed.notify_all();
    }
}

pub(super) struct Harness {
    pub(super) pool: Arc<Pool>,
    pub(super) events: Arc<Journal>,
    _factory: Unimock,
    _workers: Vec<Unimock>,
}

impl Harness {
    pub(super) fn new(size: usize, modes: &[Mode], hook: Arc<dyn Fn(Event) + Send + Sync>) -> Self {
        Self::build(size, modes, hook, None)
    }

    pub(super) fn fault(size: usize, modes: &[Mode], event: Event) -> Self {
        Self::fault_with_hook(size, modes, event, Arc::new(|_| {}))
    }

    pub(super) fn fault_with_hook(
        size: usize,
        modes: &[Mode],
        event: Event,
        hook: Arc<dyn Fn(Event) + Send + Sync>,
    ) -> Self {
        Self::build(
            size,
            modes,
            hook,
            Some(Arc::new(Fault {
                event,
                used: false.into(),
            })),
        )
    }

    fn build(
        size: usize,
        modes: &[Mode],
        hook: Arc<dyn Fn(Event) + Send + Sync>,
        fault: Option<Arc<Fault>>,
    ) -> Self {
        let events = Arc::new(Journal::default());
        let (workers, factory) = process::processes(modes, &events, hook, fault);
        Self {
            pool: Arc::new(Pool::new(
                Arc::new(factory.clone()),
                Arc::new(factory.clone()),
                Launch {
                    capture_durability: false,
                    repository: "/head".into(),
                    node: "node".into(),
                    entry: "sidecar.js".into(),
                    version: "test".into(),
                },
                PoolOptions {
                    size: size.try_into().unwrap(),
                    timeout_ms: None,
                },
            )),
            events,
            _factory: factory,
            _workers: workers,
        }
    }

    pub(super) fn plain(size: usize, modes: &[Mode]) -> Self {
        Self::new(size, modes, Arc::new(|_| {}))
    }

    /// Send a request that must wait for a step that a gate holds. The ticket of the pool only
    /// grows, so a request that gets a slot too early cannot hang the test.
    pub(super) fn queue(&self, call: Call) -> Queued {
        let earlier = self.pool.lock().ticket;
        let pool = self.pool.clone();
        let request = thread::spawn(move || pool.request(call));
        let state = self.pool.lock();
        let state = self
            .pool
            .ready
            .wait_timeout_while(state, ALLOWANCE, |state| state.ticket == earlier)
            .unwrap()
            .0;
        Queued {
            request,
            waits: state.waiting.len(),
            events: self.events.clone(),
            held: self.events.read(),
        }
    }
}

/// The release thread keeps the pool state, and with it clones of the mocked processes, until it
/// has finished each release. A mock can only verify its calls after its last clone is gone. A
/// failed test does not wait, because its mocks verify nothing.
impl Drop for Harness {
    fn drop(&mut self) {
        if !thread::panicking() {
            self.pool.synchronize_releases();
        }
    }
}

/// A request in the queue of the pool while a gate holds a step.
pub(super) struct Queued {
    request: JoinHandle<Result<MethodResult>>,
    waits: usize,
    events: Arc<Journal>,
    /// The events up to the held step.
    held: Vec<Event>,
}

impl Queued {
    /// Open the gate, then check that the request waited and that nothing passed the held step.
    pub(super) fn open(self, gate: &Gate) -> JoinHandle<Result<MethodResult>> {
        let events = self.events.read();
        gate.open();
        assert_eq!(self.waits, 1, "the request did not wait for the held step");
        assert_eq!(events, self.held, "an event passed the held step");
        self.request
    }
}

pub(super) fn css(root: &str, context: &str) -> Call {
    Call::ProcessCss(ProcessCss {
        source_root: root.into(),
        context: context.into(),
        repository_roots: vec![],
        module_resolution: Default::default(),
        postcss: "postcss.mjs".into(),
        source_path: "style.css".into(),
        text: String::new(),
    })
}

pub(super) fn bundle(root: &str, generation: &str) -> Call {
    Call::Bundle(BundleRequest {
        preparation: None,
        plan: None,
        params: Bundle {
            source_root: root.into(),
            configuration_directory: ".".into(),
            entry_files: vec![generation.into()],
            parts: vec![],
            file_parts: Default::default(),
            stories_files: vec![],
            instance_name_props: None,
            repository_roots: vec![],
            module_resolution: Default::default(),
            vite: false,
            vite_inputs: None,
            evaluation: None,
        },
        capture: None,
        end_service: false,
        expected_writes: None,
        main_folders: None,
    })
}

/// A bundle that starts the PostCSS process of `context` before the first stylesheet.
pub(super) fn prepared_bundle(root: &str, context: &str) -> Call {
    let Call::Bundle(mut request) = bundle(root, context) else {
        unreachable!("bundle gives a bundle call")
    };
    request.preparation = Some(PostcssPreparation {
        context: context.into(),
        modules: vec!["postcss.mjs".into()],
    });
    Call::Bundle(request)
}

pub(super) fn install(pool: &dyn SidecarPool, generation: &str) {
    pool.request(Call::CssModules(CssModules {
        generation: generation.into(),
        named_exports: None,
        folder_graphs: Default::default(),
        class_maps: Default::default(),
    }))
    .unwrap();
    pool.request(Call::Bindings(Bindings {
        generation: generation.into(),
        entries: Default::default(),
    }))
    .unwrap();
}

pub(super) fn render(generation: &str) -> Call {
    Call::RenderPage(RenderPage {
        generation: generation.into(),
        handle: "page#default".into(),
    })
}
