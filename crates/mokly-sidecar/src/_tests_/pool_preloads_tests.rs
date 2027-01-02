//! A pool checks the modules of `NODE_OPTIONS` again after a process loaded them.

use std::path::Path;
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::methods::{Call, ModuleResolution, ProcessCss};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::wire::MethodResult;
use crate::workers::{ControlMock, FactoryMock, Spawned, WorkerMock};

#[test]
fn a_process_that_answered_hello_gets_a_check_of_its_preloads() {
    let events = Arc::new(Mutex::new(Vec::new()));
    let (spawned, checked) = (events.clone(), events.clone());
    let factory = Unimock::new((
        FactoryMock::spawn
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let handshake = spawned.clone();
                let worker = Unimock::new((
                    WorkerMock::handshake
                        .next_call(matching!(_))
                        .answers_arc(Arc::new(move |_, _| {
                            handshake.lock().unwrap().push("hello");
                            Ok(())
                        })),
                    WorkerMock::request
                        .next_call(matching!(_, _))
                        .answers(&|_, _, _| Ok(MethodResult::Empty)),
                    WorkerMock::resident_bytes
                        .each_call(matching!())
                        .answers(&|_| Ok(0)),
                    ControlMock::kill
                        .each_call(matching!())
                        .answers(&|_| Ok(())),
                ))
                .no_verify_in_drop();
                Ok(Spawned {
                    worker: Box::new(worker.clone()),
                    control: Arc::new(worker),
                })
            })),
        FactoryMock::preloads
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, launch| {
                assert_eq!(launch.repository, Path::new("/base"));
                checked.lock().unwrap().push("preloads");
                None
            })),
    ));
    let pool = Pool::new(
        Arc::new(factory),
        Arc::new(Unimock::new(())),
        Launch {
            capture_durability: false,
            node: "node".into(),
            entry: "sidecar.js".into(),
            repository: "/repo".into(),
            version: "npm-version".into(),
        },
        PoolOptions {
            size: 1.try_into().unwrap(),
            timeout_ms: None,
        },
    );
    pool.request(Call::ProcessCss(ProcessCss {
        repository_roots: vec![],
        context: "css".into(),
        source_root: "/base".into(),
        module_resolution: ModuleResolution::default(),
        postcss: "config".into(),
        source_path: "style".into(),
        text: String::new(),
    }))
    .unwrap();
    assert_eq!(*events.lock().unwrap(), ["hello", "preloads"]);
}
