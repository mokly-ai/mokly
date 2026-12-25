//! Foreground work finishes while base work waits at the real admission gate.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread::{self, ThreadId};

use mokly_graph::cache::Artifact;
use mokly_graph::capture_window::CaptureConsumerMock;
use mokly_graph::closure::Closure;
use mokly_graph::error::Result;
use mokly_graph::workers::{
    ArtifactWorker, ArtifactWorkerMock, ComparisonTaskMock, RenderWorkers, ThreadWorkers,
};
use mokly_server::changes::ChangeToken;
use mokly_server::foreground::Foreground;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::{PoolMock, SidecarPool};
use mokly_sidecar::wire::MethodResult;
use unimock::{MockFn, Unimock, matching};

use crate::serve_capture_workers;
use crate::serve_eager_workers::{DeferredWorkers, PendingWorkers};
use crate::serve_pool::{PoolScheduling, ServePool};

use super::serve_claim_failure_support::HANG_GUARD;
use super::serve_pool_support::{capacity, css};

#[test]
fn a_base_capture_at_admission_does_not_take_the_foreground_render_worker() {
    let events = Arc::new(Mutex::new(Vec::new()));
    let recorded = events.clone();
    let inner = Unimock::new(
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                let Call::ProcessCss(params) = call else {
                    panic!("expected sidecar request")
                };
                recorded.lock().unwrap().push(params.source_root);
                Ok(MethodResult::Empty)
            })),
    );
    let scheduler = Arc::new(ServePool::new(Arc::new(inner.clone()), capacity(1)));
    let shared: Arc<dyn RenderWorkers> = Arc::new(ThreadWorkers::new(1).unwrap());
    let id = Arc::new(Mutex::new(None));
    let recorded_id = id.clone();
    let identify = Unimock::new(ComparisonTaskMock::run.each_call(matching!(_)).answers_arc(
        Arc::new(move |_, _| *recorded_id.lock().unwrap() = Some(thread::current().id())),
    ));
    shared.comparison_tasks(1, &identify);
    let (started, started_wait) = mpsc::channel();
    let workers = serve_capture_workers::workers(shared.clone(), scheduler.clone()).unwrap();
    let base = scheduler.pool(Some(Arc::new(ChangeToken::default())));
    let finished = Arc::new(AtomicBool::new(false));
    let completed = finished.clone();
    let task = Unimock::new(
        ComparisonTaskMock::run
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                started.send(thread::current().id()).unwrap();
                assert!(matches!(
                    base.request(css("/base", 0)).unwrap(),
                    MethodResult::Empty
                ));
                completed.store(true, Ordering::SeqCst);
            })),
    );
    let consumer = Unimock::new((
        CaptureConsumerMock::admit
            .each_call(matching!(_))
            .answers(&|_, index| index == 0),
        CaptureConsumerMock::complete
            .each_call(matching!(_))
            .returns(true),
    ));
    let mut capture = Join(None);
    {
        let _foreground = scheduler.enter();
        let task = task.clone();
        let mut consumer = consumer.clone();
        capture.0 = Some(thread::spawn(move || {
            workers.capture_window(1, &task, &mut consumer)
        }));
        {
            let mut state = scheduler.gate.state.lock().unwrap();
            while state.waiting_base != 1 {
                state = scheduler.gate.changed.wait(state).unwrap();
            }
        }
        assert_ne!(
            started_wait.recv().unwrap(),
            id.lock().unwrap().unwrap(),
            "the base admission wait must hold no foreground worker"
        );
        let head = scheduler.pool(None);
        let render = Unimock::new(
            ArtifactWorkerMock::artifact
                .each_call(matching!("foreground"))
                .answers_arc(Arc::new(move |_, _| {
                    assert!(matches!(
                        head.request(css("/head", 0)).unwrap(),
                        MethodResult::Empty
                    ));
                    Ok(Arc::new(Artifact {
                        bytes: b"foreground".to_vec(),
                        document: None,
                        fragment: None,
                        content_type: "text/html".into(),
                    }))
                })),
        );
        assert_eq!(
            shared.document("foreground", &render).unwrap().bytes,
            b"foreground"
        );
        assert!(!finished.load(Ordering::SeqCst));
        assert_eq!(*events.lock().unwrap(), ["/head"]);
    }
    capture.0.take().unwrap().join().unwrap();
    assert!(finished.load(Ordering::SeqCst));
    assert_eq!(*events.lock().unwrap(), ["/head", "/base"]);
}

#[test]
fn a_base_closure_at_admission_does_not_take_the_foreground_render_worker() {
    foreground_finishes_during_a_base_read(|workers, job| {
        workers.closure("base", job).unwrap();
    });
}

#[test]
fn a_base_document_at_admission_does_not_take_the_foreground_render_worker() {
    foreground_finishes_during_a_base_read(|workers, job| {
        workers.document("base", job).unwrap();
    });
}

/// Hold one HTTP request open while `read` waits for sidecar admission on the base side.
/// The one shared render worker must still run the render of that request. The read goes
/// through the workers of an adopted base graph, as the reads of a kept base do.
fn foreground_finishes_during_a_base_read(read: fn(&dyn RenderWorkers, &dyn ArtifactWorker)) {
    let events = Arc::new(Mutex::new(Vec::new()));
    let recorded = events.clone();
    let inner = Unimock::new(
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                let Call::ProcessCss(params) = call else {
                    panic!("expected sidecar request")
                };
                recorded.lock().unwrap().push(params.source_root);
                Ok(MethodResult::Empty)
            })),
    );
    let scheduler = Arc::new(ServePool::new(Arc::new(inner.clone()), capacity(1)));
    let shared: Arc<dyn RenderWorkers> = Arc::new(ThreadWorkers::new(1).unwrap());
    let workers = DeferredWorkers {
        preparation: shared.clone(),
        capture: Mutex::new(None),
    };
    workers.adopt(serve_capture_workers::workers(shared.clone(), scheduler.clone()).unwrap());
    let threads = Arc::new(Mutex::new(Vec::new()));
    let base = Read {
        pool: scheduler.pool(Some(Arc::new(ChangeToken::default()))),
        root: "/base",
        threads: threads.clone(),
    };
    let head = Read {
        pool: scheduler.pool(None),
        root: "/head",
        threads: Arc::default(),
    };
    let id = Arc::new(Mutex::new(None));
    let recorded_id = id.clone();
    let identify = Unimock::new(ComparisonTaskMock::run.each_call(matching!(_)).answers_arc(
        Arc::new(move |_, _| *recorded_id.lock().unwrap() = Some(thread::current().id())),
    ));
    shared.comparison_tasks(1, &identify);
    let mut waiting = Join(None);
    {
        let _foreground = scheduler.enter();
        let ended = Ended {
            scheduler: scheduler.clone(),
            flag: Arc::default(),
        };
        let flag = ended.flag.clone();
        waiting.0 = Some(thread::spawn(move || {
            let _ended = ended;
            read(&workers, &base);
        }));
        {
            let state = scheduler.gate.state.lock().unwrap();
            let (state, _) = scheduler
                .gate
                .changed
                .wait_timeout_while(state, HANG_GUARD, |state| {
                    state.waiting_base != 1 && !flag.load(Ordering::SeqCst)
                })
                .unwrap();
            assert!(
                !flag.load(Ordering::SeqCst),
                "the base read ended before the foreground request"
            );
            assert_eq!(state.waiting_base, 1, "the base read must reach admission");
        }
        assert_ne!(
            threads.lock().unwrap()[0],
            id.lock().unwrap().unwrap(),
            "the base admission wait must hold no foreground worker"
        );
        shared.document("foreground", &head).unwrap();
        assert_eq!(*events.lock().unwrap(), ["/head"]);
    }
    waiting.0.take().unwrap().join().unwrap();
    assert_eq!(*events.lock().unwrap(), ["/head", "/base"]);
}

/// Wakes the admission wait of the test when the base read returns or panics.
struct Ended {
    scheduler: Arc<ServePool>,
    flag: Arc<AtomicBool>,
}

impl Drop for Ended {
    fn drop(&mut self) {
        let _state = self.scheduler.gate.state.lock();
        self.flag.store(true, Ordering::SeqCst);
        self.scheduler.gate.changed.notify_all();
    }
}

/// A render worker job that makes one sidecar call on its own side.
struct Read {
    pool: Arc<dyn SidecarPool>,
    root: &'static str,
    threads: Arc<Mutex<Vec<ThreadId>>>,
}

impl ArtifactWorker for Read {
    fn artifact(&self, _route: &str) -> Result<Arc<Artifact>> {
        self.threads.lock().unwrap().push(thread::current().id());
        assert!(matches!(
            self.pool.request(css(self.root, 0)).unwrap(),
            MethodResult::Empty
        ));
        Ok(Arc::new(Artifact {
            bytes: Vec::new(),
            document: None,
            fragment: None,
            content_type: "text/html".into(),
        }))
    }
    fn closure_job(&self, route: &str) -> Result<Closure> {
        self.artifact(route)?;
        Ok(Closure::default())
    }
}

struct Join(Option<thread::JoinHandle<()>>);

impl Drop for Join {
    fn drop(&mut self) {
        if let Some(thread) = self.0.take() {
            thread.join().unwrap();
        }
    }
}
