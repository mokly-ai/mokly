//! Idle release preserves the pool, active requests, and shutdown state.

use std::collections::VecDeque;
use std::path::Path;
use std::sync::{Arc, Mutex, mpsc};
use std::thread;

use unimock::{Clause, MockFn, Unimock, matching};

use crate::error::Error;
use crate::methods::{Call, ModuleResolution, ProcessCss};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::results::Css;
use crate::wire::MethodResult;
use crate::workers::{ClockMock, ControlMock, FactoryMock, Spawned, WorkerMock};

fn call(context: &str) -> Call {
    Call::ProcessCss(ProcessCss {
        repository_roots: Vec::new(),
        context: context.into(),
        source_root: "/repo".into(),
        module_resolution: ModuleResolution::default(),
        postcss: "config.mjs".into(),
        source_path: "style.css".into(),
        text: "a{}".into(),
    })
}

fn css(text: &str) -> MethodResult {
    MethodResult::Css(Css {
        read_evidence: Default::default(),
        unmapped_dependency_directories: None,
        text: text.into(),
        dependencies: Vec::new(),
    })
}

fn text(result: MethodResult) -> String {
    let MethodResult::Css(result) = result else {
        panic!("expected a PostCSS result");
    };
    result.text
}

fn worker(request: impl Clause) -> Spawned {
    let mock = Unimock::new((
        WorkerMock::handshake
            .some_call(matching!(30_000))
            .returns(Ok(())),
        WorkerMock::resident_bytes
            .some_call(matching!())
            .returns(Ok(0)),
        request,
    ));
    Spawned {
        worker: Box::new(mock.clone()),
        control: Arc::new(mock),
    }
}

fn reply(value: &str) -> impl Clause {
    WorkerMock::request
        .next_call(matching!(_, 60_000))
        .returns(Ok(css(value)))
}

fn exit(events: Arc<Mutex<Vec<&'static str>>>) -> impl Clause {
    let shutdown = events.clone();
    (
        ControlMock::shutdown
            .next_call(matching!())
            .answers_arc(Arc::new(move |_| {
                shutdown.lock().unwrap().push("shutdown");
                Ok(())
            })),
        ControlMock::finish
            .next_call(matching!(2_123))
            .answers_arc(Arc::new(move |_, _| {
                events.lock().unwrap().push("finish");
                Ok(())
            })),
    )
}

fn pool(size: usize, workers: Vec<Spawned>) -> Pool {
    let count = workers.len();
    let workers = Mutex::new(VecDeque::from(workers));
    let factory = Unimock::new(
        FactoryMock::spawn
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                Ok(workers.lock().unwrap().pop_front().unwrap())
            }))
            .n_times(count),
    );
    Pool::new(
        Arc::new(factory),
        Arc::new(Unimock::new(
            ClockMock::now_ms.some_call(matching!()).returns(123_u64),
        )),
        Launch {
            capture_durability: false,
            node: "node".into(),
            entry: "sidecar.js".into(),
            repository: "/repo".into(),
            version: "test".into(),
        },
        PoolOptions {
            size: size.try_into().unwrap(),
            timeout_ms: None,
        },
    )
}

#[test]
fn releasing_an_idle_worker_allows_a_late_request_on_a_new_process() {
    let events = Arc::new(Mutex::new(Vec::new()));
    let pool = pool(
        1,
        vec![
            worker((reply("first"), exit(events.clone()))),
            worker(reply("replacement")),
        ],
    );
    assert_eq!(text(pool.request(call("css")).unwrap()), "first");

    pool.release_idle().unwrap();
    assert_eq!(*events.lock().unwrap(), ["shutdown", "finish"]);
    {
        let state = pool.lock();
        assert_eq!(state.available, [0]);
        assert_eq!(state.allocated(), 1);
        assert!(state.memory.contains_key(&0));
        assert!(state.slots[0].is_none());
        assert!(state.controls.is_empty());
        assert!(state.source_roots.is_empty());
        assert_eq!(state.affinity["css"].index, 0);
        assert_eq!(state.affinity["css"].source_root, Path::new("/repo"));
    }
    assert_eq!(text(pool.request(call("css")).unwrap()), "replacement");
}

#[test]
fn idle_release_leaves_an_in_flight_request_running() {
    let (started, entered) = mpsc::channel();
    let (complete, resume) = mpsc::channel();
    let resume = Mutex::new(resume);
    let busy = worker(
        WorkerMock::request
            .next_call(matching!(_, 60_000))
            .answers_arc(Arc::new(move |_, _, _| {
                started.send(()).unwrap();
                resume.lock().unwrap().recv().unwrap();
                Ok(css("busy"))
            })),
    );
    let events = Arc::new(Mutex::new(Vec::new()));
    let pool = pool(2, vec![busy, worker((reply("idle"), exit(events.clone())))]);
    let (idle, release, closed_while_busy, busy) = thread::scope(|scope| {
        let complete = complete;
        let running = scope.spawn(|| pool.request(call("busy")));
        entered.recv().unwrap();
        let idle = pool.request(call("idle"));
        let release = pool.release_idle();
        let closed = events.lock().unwrap().clone();
        complete.send(()).unwrap();
        (idle, release, closed, running.join().unwrap())
    });

    assert_eq!(text(idle.unwrap()), "idle");
    release.unwrap();
    assert_eq!(closed_while_busy, ["shutdown", "finish"]);
    assert_eq!(text(busy.unwrap()), "busy");
}

#[test]
fn idle_release_does_nothing_after_shutdown() {
    let events = Arc::new(Mutex::new(Vec::new()));
    let pool = pool(1, vec![worker((reply("first"), exit(events.clone())))]);
    assert_eq!(text(pool.request(call("css")).unwrap()), "first");
    pool.shutdown().unwrap();

    pool.release_idle().unwrap();
    assert_eq!(*events.lock().unwrap(), ["shutdown", "finish"]);
    assert!(matches!(pool.request(call("css")), Err(Error::Cancelled)));
}
