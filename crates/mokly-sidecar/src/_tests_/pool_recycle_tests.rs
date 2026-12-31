//! Render and resident-set boundaries use operation counts, not wall time.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use unimock::{MockFn, Unimock, matching};

use crate::bindings::Bindings;
use crate::compiled_fixture::compiled;
use crate::methods::{Bundle, Call, ModuleResolution, ProcessCss, RenderPage};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions, Recycling};
use crate::pool_state::Slot;
use crate::results::Page;
use crate::wire::MethodResult;
use crate::workers::{ClockMock, ControlMock, FactoryMock, Spawned, WorkerMock};

fn pool(mock: Unimock) -> Pool {
    Pool::new(
        Arc::new(Unimock::new(())),
        Arc::new(mock),
        Launch {
            capture_durability: false,
            node: "node".into(),
            entry: "sidecar.js".into(),
            repository: "/repo".into(),
            version: "test".into(),
        },
        PoolOptions {
            size: 1.try_into().unwrap(),
            timeout_ms: None,
        },
    )
}

fn seed(pool: &Pool, worker: Unimock) {
    let mut state = pool.lock();
    let request_worker = worker.clone();
    let control = Arc::new(worker);
    let bindings = Arc::new(Bindings {
        generation: "g".into(),
        entries: BTreeMap::new(),
    });
    state.slots.push(Some(Slot {
        source_root: "/repo".into(),
        worker: Box::new(request_worker),
        control: control.clone(),
        generations: BTreeMap::from([("g".into(), 0)]),
        maps: BTreeSet::from(["g".into()]),
        described: BTreeSet::from(["g".into()]),
        bindings: BTreeMap::from([("g".into(), bindings.clone())]),
        contexts: BTreeSet::new(),
        renders: 0,
        requests: 1,
        last_compilation: None,
    }));
    state.available.push_back(0);
    state.controls.insert(0, control);
    state.epochs.insert("g".into(), 0);
    state.modules.insert("g".into(), Default::default());
    state.compiled.insert("g".into(), Arc::new(compiled("g")));
    state.bindings.insert("g".into(), bindings);
    state.bundles.insert(
        "g".into(),
        Bundle {
            vite: false,
            vite_inputs: None,
            evaluation: None,
            entry_files: Vec::new(),
            parts: Vec::new(),
            file_parts: Default::default(),
            stories_files: Vec::new(),
            instance_name_props: None,
            module_resolution: ModuleResolution::default(),
            source_root: "/repo".into(),
            configuration_directory: ".".into(),
            repository_roots: Vec::new(),
        },
    );
}

#[test]
fn render_500_recycles_after_the_inflight_result_returns() {
    let worker = Unimock::new((
        WorkerMock::request
            .each_call(matching!(_, 30_000))
            .answers(&|_, _, _| {
                Ok(MethodResult::Page(Page {
                    html: "document".into(),
                    resources: Vec::new(),
                    repository_loads: Default::default(),
                }))
            })
            .n_times(500),
        WorkerMock::resident_bytes
            .each_call(matching!())
            .answers(&|_| Ok(0))
            .n_times(500),
        ControlMock::shutdown.next_call(matching!()).returns(Ok(())),
        ControlMock::finish
            .next_call(matching!(2_100))
            .returns(Ok(())),
    ));
    let pool = pool(Unimock::new(
        ClockMock::now_ms.next_call(matching!()).returns(100_u64),
    ));
    seed(&pool, worker);
    for _ in 0..499 {
        assert!(matches!(
            pool.request(Call::RenderPage(RenderPage {
                generation: "g".into(),
                handle: "x#page".into()
            }))
            .unwrap(),
            MethodResult::Page(_)
        ));
    }
    assert_eq!(pool.lock().slots[0].as_ref().unwrap().renders, 499);
    pool.request(Call::RenderPage(RenderPage {
        generation: "g".into(),
        handle: "x#page".into(),
    }))
    .unwrap();
    assert!(pool.lock().slots[0].is_none());
}

#[test]
fn memory_only_recycling_keeps_500_renders_and_retires_over_one_gib() {
    let samples = AtomicUsize::new(0);
    let worker = Unimock::new((
        WorkerMock::request
            .each_call(matching!(_, 30_000))
            .answers(&|_, _, _| {
                Ok(MethodResult::Page(Page {
                    html: "document".into(),
                    resources: Vec::new(),
                    repository_loads: Default::default(),
                }))
            })
            .at_least_times(500),
        WorkerMock::resident_bytes
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let sampled = samples.fetch_add(1, Ordering::Relaxed);
                Ok(if sampled < 500 {
                    1_073_741_824
                } else {
                    1_073_741_825
                })
            }))
            .at_least_times(500),
        ControlMock::shutdown.next_call(matching!()).returns(Ok(())),
        ControlMock::finish
            .next_call(matching!(2_100))
            .returns(Ok(())),
    ));
    let pool = pool(Unimock::new(
        ClockMock::now_ms.next_call(matching!()).returns(100_u64),
    ))
    .with_recycling(Recycling::MemoryOnly);
    seed(&pool, worker);
    let render = || {
        Call::RenderPage(RenderPage {
            generation: "g".into(),
            handle: "x#page".into(),
        })
    };
    for _ in 0..500 {
        assert!(matches!(
            pool.request(render()).unwrap(),
            MethodResult::Page(_)
        ));
    }
    assert_eq!(
        pool.lock().slots[0].as_ref().map(|slot| slot.renders),
        Some(500),
        "a healthy one-shot worker stays live after render 500"
    );
    assert!(matches!(
        pool.request(render()).unwrap(),
        MethodResult::Page(_)
    ));
    assert!(pool.lock().slots[0].is_none());
}

#[test]
fn resident_set_recycles_only_after_one_gib_is_exceeded() {
    let worker = Unimock::new((
        WorkerMock::request
            .each_call(matching!(_, 60_000))
            .answers(&|_, _, _| Ok(MethodResult::Empty))
            .n_times(2),
        WorkerMock::resident_bytes
            .next_call(matching!())
            .returns(Ok(1_073_741_824_u64)),
        WorkerMock::resident_bytes
            .next_call(matching!())
            .returns(Ok(1_073_741_825_u64)),
        ControlMock::shutdown.next_call(matching!()).returns(Ok(())),
        ControlMock::finish
            .next_call(matching!(2_100))
            .returns(Ok(())),
    ));
    let pool = pool(Unimock::new(
        ClockMock::now_ms.next_call(matching!()).returns(100_u64),
    ));
    seed(&pool, worker);
    let call = || {
        Call::ProcessCss(ProcessCss {
            repository_roots: Vec::new(),
            context: "css".into(),
            source_root: "/repo".into(),
            module_resolution: ModuleResolution::default(),
            postcss: "config".into(),
            source_path: "source".into(),
            text: String::new(),
        })
    };
    pool.request(call()).unwrap();
    assert!(pool.lock().slots[0].is_some());
    pool.request(call()).unwrap();
    assert!(pool.lock().slots[0].is_none());
}

#[test]
fn a_fresh_oversized_worker_gets_one_request_before_memory_recycling() {
    let mut pool = pool(Unimock::new(
        ClockMock::now_ms
            .each_call(matching!())
            .returns(100_u64)
            .n_times(2),
    ));
    for count in [2, 4] {
        let common = (
            WorkerMock::handshake
                .next_call(matching!(30_000))
                .returns(Ok(())),
            WorkerMock::request
                .each_call(matching!(_, 60_000))
                .answers(&|_, _, _| Ok(MethodResult::Empty))
                .n_times(count),
            WorkerMock::resident_bytes
                .each_call(matching!())
                .answers(&|_| Ok(1_073_741_825_u64))
                .n_times(if count == 2 { 2 } else { 1 }),
            ControlMock::shutdown.next_call(matching!()).returns(Ok(())),
            ControlMock::finish
                .next_call(matching!(2_100))
                .returns(Ok(())),
        );
        let worker = if count == 4 {
            Unimock::new((
                common,
                WorkerMock::memory_pressure
                    .some_call(matching!())
                    .returns(()),
            ))
        } else {
            Unimock::new(common)
        };
        pool.factory = Arc::new(Unimock::new(
            FactoryMock::spawn
                .next_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    Ok(Spawned {
                        worker: Box::new(worker.clone()),
                        control: Arc::new(worker.clone()),
                    })
                })),
        ));
        let call = Call::ProcessCss(ProcessCss {
            repository_roots: Vec::new(),
            context: "css".into(),
            source_root: "/repo".into(),
            module_resolution: ModuleResolution::default(),
            postcss: "config".into(),
            source_path: "source".into(),
            text: String::new(),
        });
        for completed in 1..count {
            pool.request(call.clone()).unwrap();
            assert_eq!(
                pool.lock().slots[0].as_ref().unwrap().requests,
                completed as u64
            );
        }
        pool.request(call).unwrap();
        assert!(pool.lock().slots[0].is_none());
    }
}
