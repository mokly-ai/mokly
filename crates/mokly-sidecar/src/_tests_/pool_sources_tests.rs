//! Launch directories stay fixed across head/base work and generation restoration.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::methods::{Bundle, Call, Describe, ProcessCss, RenderPage};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::postcss_preparation::PrepareContext;
use crate::wire::MethodResult;
use crate::workers::{ClockMock, ControlMock, FactoryMock, Spawned, WorkerMock};

fn pool(factory: Unimock, size: usize) -> Pool {
    Pool::new(
        Arc::new(factory),
        Arc::new(Unimock::new(())),
        Launch {
            capture_durability: false,
            repository: "/head".into(),
            node: "node".into(),
            entry: "/package/sidecar.js".into(),
            version: "test".into(),
        },
        PoolOptions {
            size: size.try_into().unwrap(),
            timeout_ms: None,
        },
    )
}

#[derive(Debug, PartialEq, Eq)]
enum Event {
    Spawn(PathBuf),
    Kill(PathBuf),
    Exit(PathBuf),
}

fn css(root: &str) -> Call {
    Call::ProcessCss(ProcessCss {
        source_root: root.into(),
        context: root.into(),
        repository_roots: vec![],
        module_resolution: Default::default(),
        postcss: "postcss.mjs".into(),
        source_path: "style.css".into(),
        text: String::new(),
    })
}

#[test]
fn changing_source_roots_kills_the_old_process_before_spawning_in_the_new_root() {
    let launches = Arc::new(Mutex::new(Vec::new()));
    let observed = launches.clone();
    let events = Arc::new(Mutex::new(Vec::new()));
    let ordered = events.clone();
    let factory = Unimock::new(
        FactoryMock::spawn
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, launch| {
                observed.lock().unwrap().push(launch.repository.clone());
                ordered
                    .lock()
                    .unwrap()
                    .push(Event::Spawn(launch.repository.clone()));
                let (ended, exited) = (ordered.clone(), ordered.clone());
                let (root, exited_root) = (launch.repository.clone(), launch.repository.clone());
                let last = observed.lock().unwrap().len() == 3;
                let lifecycle = (
                    WorkerMock::handshake
                        .next_call(matching!(30_000))
                        .returns(Ok(())),
                    WorkerMock::request
                        .each_call(matching!(_, _))
                        .answers(&|_, _, _| Ok(MethodResult::Empty)),
                    WorkerMock::resident_bytes
                        .each_call(matching!())
                        .answers(&|_| Ok(0)),
                    ControlMock::kill
                        .next_call(matching!())
                        .answers_arc(Arc::new(move |_| {
                            ended.lock().unwrap().push(Event::Kill(root.clone()));
                            Ok(())
                        })),
                );
                let exit = ControlMock::finish
                    .next_call(matching!(2_100))
                    .answers_arc(Arc::new(move |_, _| {
                        exited
                            .lock()
                            .unwrap()
                            .push(Event::Exit(exited_root.clone()));
                        Ok(())
                    }));
                let process = if last {
                    Unimock::new(lifecycle)
                } else {
                    Unimock::new((lifecycle, exit))
                };
                Ok(Spawned {
                    worker: Box::new(process.clone()),
                    control: Arc::new(process),
                })
            }))
            .n_times(3),
    );
    let mut pool = pool(factory, 1);
    pool.clock = Arc::new(Unimock::new(
        ClockMock::now_ms.each_call(matching!()).returns(100_u64),
    ));
    for root in ["/head", "/head", "/base", "/base", "/head"] {
        pool.request(css(root)).unwrap();
    }
    let affinities = pool.lock().affinity.keys().cloned().collect::<Vec<_>>();
    pool.abort().unwrap();
    assert_eq!(affinities, ["/head"]);
    assert_eq!(
        *launches.lock().unwrap(),
        [Path::new("/head"), Path::new("/base"), Path::new("/head")]
    );
    assert_eq!(
        *events.lock().unwrap(),
        [
            Event::Spawn("/head".into()),
            Event::Kill("/head".into()),
            Event::Exit("/head".into()),
            Event::Spawn("/base".into()),
            Event::Kill("/base".into()),
            Event::Exit("/base".into()),
            Event::Spawn("/head".into()),
            Event::Kill("/head".into()),
        ]
    );
}

#[test]
fn a_public_prepare_context_spawns_in_its_root_and_its_stylesheet_reaches_that_process() {
    let launches = Arc::new(Mutex::new(Vec::new()));
    let calls = Arc::new(Mutex::new(Vec::new()));
    let (observed, received) = (launches.clone(), calls.clone());
    let factory = Unimock::new(
        FactoryMock::spawn
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, launch| {
                let process = {
                    let mut launches = observed.lock().unwrap();
                    launches.push(launch.repository.clone());
                    launches.len()
                };
                let received = received.clone();
                let worker = Unimock::new((
                    WorkerMock::handshake
                        .next_call(matching!(_))
                        .returns(Ok(())),
                    WorkerMock::request
                        .each_call(matching!(_, _))
                        .answers_arc(Arc::new(move |_, request, _| {
                            received
                                .lock()
                                .unwrap()
                                .push((process, request.call.to_string()));
                            Ok(MethodResult::Empty)
                        })),
                    WorkerMock::resident_bytes
                        .each_call(matching!())
                        .answers(&|_| Ok(0)),
                    ControlMock::kill.next_call(matching!()).returns(Ok(())),
                ));
                Ok(Spawned {
                    worker: Box::new(worker.clone()),
                    control: Arc::new(worker),
                })
            })),
    );
    let pool = pool(factory, 1);
    pool.request(Call::PrepareContext(PrepareContext {
        context: "/base".into(),
        postcss: "postcss.mjs".into(),
        source_root: "/base".into(),
        repository_roots: vec![],
        module_resolution: Default::default(),
    }))
    .unwrap();
    {
        let state = pool.lock();
        let context = BTreeSet::from(["/base".to_owned()]);
        assert_eq!(*launches.lock().unwrap(), [Path::new("/base")]);
        assert_eq!(state.contexts, context);
        assert_eq!(state.slots[0].as_ref().unwrap().contexts, context);
        let affinity = &state.affinity["/base"];
        assert_eq!(
            (affinity.index, affinity.source_root.as_path()),
            (0, Path::new("/base"))
        );
    }
    pool.request(css("/base")).unwrap();
    pool.abort().unwrap();
    assert_eq!(*launches.lock().unwrap(), [Path::new("/base")]);
    assert_eq!(
        *calls.lock().unwrap(),
        [
            (1, "prepareContext /base".to_owned()),
            (1, "postcss.mjs for style.css".to_owned())
        ]
    );
}

#[test]
fn reloaded_generations_select_the_original_base_root() {
    let pool = pool(Unimock::new(()), 1);
    pool.lock().bundles.insert(
        "base".into(),
        Bundle {
            source_root: "/base".into(),
            configuration_directory: String::new(),
            entry_files: vec![],
            parts: vec![],
            file_parts: Default::default(),
            stories_files: vec![],
            instance_name_props: None,
            module_resolution: Default::default(),
            repository_roots: vec![],
            vite: false,
            vite_inputs: None,
            evaluation: None,
        },
    );
    for call in [
        Call::Describe(Describe {
            generation: "base".into(),
            storybook_entries: Default::default(),
        }),
        Call::RenderPage(RenderPage {
            generation: "base".into(),
            handle: "page#default".into(),
        }),
    ] {
        assert_eq!(pool.source_root(&call).as_deref(), Some(Path::new("/base")));
    }
}

#[test]
fn three_slots_keep_two_workers_when_source_roots_alternate() {
    for pairs in [4, 16] {
        let launches = Arc::new(Mutex::new(Vec::new()));
        let observed = launches.clone();
        let factory = Unimock::new(FactoryMock::spawn.each_call(matching!(_)).answers_arc(
            Arc::new(move |_, launch| {
                observed.lock().unwrap().push(launch.repository.clone());
                let worker = Unimock::new((
                    WorkerMock::handshake
                        .next_call(matching!(_))
                        .returns(Ok(())),
                    WorkerMock::request
                        .each_call(matching!(_, _))
                        .answers(&|_, _, _| Ok(MethodResult::Empty)),
                    WorkerMock::resident_bytes
                        .each_call(matching!())
                        .answers(&|_| Ok(0)),
                    ControlMock::kill.next_call(matching!()).returns(Ok(())),
                ));
                Ok(Spawned {
                    worker: Box::new(worker.clone()),
                    control: Arc::new(worker),
                })
            }),
        ));
        let pool = pool(factory, 3);
        for _ in 0..pairs {
            for root in ["/head", "/base"] {
                pool.request(css(root)).unwrap();
            }
        }
        pool.abort().unwrap();
        assert_eq!(
            *launches.lock().unwrap(),
            [Path::new("/head"), Path::new("/base")],
            "{pairs} alternating pairs"
        );
    }
}
