//! Two process slots must replay the current maps and binding tables.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::bindings::{Bindings, EntryBinding};
use crate::compiled_fixture::compiled;
use crate::definitions::Definitions;
use crate::fixture_leases::FixtureLeases;
use crate::methods::{
    Bundle, BundleRequest, Call, CssModules, Describe, ModuleResolution, RenderPage,
};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::pool_state::Slot;
use crate::results;
use crate::wire::MethodResult;
use crate::workers::WorkerMock;

fn label(call: &Call) -> String {
    match call {
        Call::Dispose(_) => "dispose".into(),
        Call::Bundle(_) => "bundle".into(),
        Call::RestoreGeneration(_) => "restore".into(),
        Call::Describe(_) => "describe".into(),
        Call::CssModules(value) => format!("maps:{}", value.class_maps["card.module.css"]["card"]),
        Call::Bindings(value) => format!("bindings:{}", value.entries["entry#default"].path),
        Call::RenderPage(_) => "render".into(),
        _ => panic!("unexpected request"),
    }
}

fn worker(expected: &[&str], calls: usize) -> Unimock {
    let order = Mutex::new(
        expected
            .iter()
            .map(|s| s.to_string())
            .collect::<VecDeque<_>>(),
    );
    let count = expected.len();
    Unimock::new((
        WorkerMock::request
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, request, _| {
                assert_eq!(
                    order.lock().unwrap().pop_front().unwrap(),
                    label(&request.call)
                );
                Ok(match &request.call {
                    Call::Bundle(_) => MethodResult::Bundle(Box::new(results::Bundle {
                        read_states: None,
                        plan: None,
                        unmapped_dependency_directories: None,
                        epoch: 0,
                        already_described: false,
                        cache: None,
                        reused: false,
                        compiled: Arc::new(compiled("g")),
                        generation: "g".into(),
                        modules: Default::default(),
                    })),
                    Call::Describe(_) => MethodResult::Definitions(Definitions {
                        screens: Vec::new(),
                        pages: Vec::new(),
                        use_cases: Vec::new(),
                        folders: Vec::new(),
                        components: Vec::new(),
                        stories: Vec::new(),
                        story_registrations: None,
                        repository_loads: None,
                        diagnostics: Vec::new(),
                    }),
                    Call::RenderPage(_) => MethodResult::Page(results::Page {
                        html: "new-control".into(),
                        resources: Vec::new(),
                        repository_loads: Default::default(),
                    }),
                    _ => MethodResult::Empty,
                })
            }))
            .n_times(count),
        WorkerMock::resident_bytes
            .each_call(matching!())
            .answers(&|_| Ok(0))
            .n_times(calls),
    ))
}

fn bundle() -> Bundle {
    Bundle {
        vite: false,
        vite_inputs: None,
        evaluation: None,
        entry_files: vec!["entry".into()],
        parts: vec![],
        file_parts: Default::default(),
        stories_files: Vec::new(),
        instance_name_props: None,
        module_resolution: ModuleResolution::default(),
        source_root: "/repo".into(),
        configuration_directory: ".".into(),
        repository_roots: Vec::new(),
    }
}

fn maps(value: &str) -> CssModules {
    CssModules {
        generation: "g".into(),
        named_exports: None,
        folder_graphs: Default::default(),
        class_maps: BTreeMap::from([(
            "card.module.css".into(),
            BTreeMap::from([("card".into(), value.into())]),
        )]),
    }
}

fn bindings(value: &str) -> Bindings {
    Bindings {
        generation: "g".into(),
        entries: BTreeMap::from([(
            "entry#default".into(),
            EntryBinding {
                path: value.into(),
                title: value.into(),
            },
        )]),
    }
}

fn pair(first: Unimock, second: Unimock) -> Pool {
    let pool = Pool::new(
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Launch {
            capture_durability: false,
            node: "node".into(),
            entry: "sidecar.js".into(),
            repository: "/repo".into(),
            version: "test".into(),
        },
        PoolOptions {
            size: 2.try_into().unwrap(),
            timeout_ms: None,
        },
    );
    {
        let mut state = pool.lock();
        let retained = Arc::new(bindings("old/card"));
        for mock in [first, second] {
            state.slots.push(Some(Slot {
                source_root: "/repo".into(),
                worker: Box::new(mock.clone()),
                control: Arc::new(mock),
                generations: BTreeMap::from([("g".into(), 0)]),
                maps: BTreeSet::from(["g".into()]),
                described: BTreeSet::from(["g".into()]),
                bindings: BTreeMap::from([("g".into(), retained.clone())]),
                contexts: BTreeSet::new(),
                renders: 0,
                requests: 1,
                last_compilation: None,
            }));
        }
        state.available.push_back(0);
        state.available.push_back(1);
        state.bundles.insert("g".into(), bundle());
        state.epochs.insert("g".into(), 0);
        state.modules.insert("g".into(), Default::default());
        state.compiled.insert("g".into(), Arc::new(compiled("g")));
        state.leases.insert("g".into(), BTreeSet::from([0]));
        state.maps.insert("g".into(), maps("old-control"));
        state.bindings.insert("g".into(), retained);
    }
    pool
}

fn render(pool: &Pool) {
    assert!(matches!(
        pool.request(Call::RenderPage(RenderPage {
            generation: "g".into(),
            handle: "entry#default".into()
        }))
        .unwrap(),
        MethodResult::Page(_)
    ));
}

#[test]
fn a_busy_second_process_reloads_maps_after_release_and_rebundle() {
    let sequence = [
        "dispose",
        "restore",
        "maps:new-control",
        "describe",
        "bindings:new/card",
        "render",
    ];
    let pool = pair(
        worker(
            &[
                "dispose",
                "restore",
                "bundle",
                "dispose",
                "maps:new-control",
                "describe",
                "bindings:new/card",
                "render",
            ],
            5,
        ),
        worker(&sequence, 1),
    );
    let mut leases = FixtureLeases::only(&pool, 0);
    pool.release_generation("g", 0);
    pool.synchronize_releases();
    pool.request(Call::Bundle(BundleRequest {
        preparation: None,
        plan: None,
        params: bundle(),
        capture: None,
        end_service: false,
        expected_writes: None,
        main_folders: None,
    }))
    .unwrap();
    pool.request(Call::CssModules(maps("new-control"))).unwrap();
    pool.request(Call::Describe(Describe {
        generation: "g".into(),
        storybook_entries: Default::default(),
    }))
    .unwrap();
    pool.request(Call::Bindings(bindings("new/card"))).unwrap();
    leases.hold(0);
    leases.release(1);
    render(&pool);
    leases.hold(1);
    leases.release(0);
    render(&pool);
    leases.release(1);
}

#[test]
fn an_updated_binding_table_is_replayed_on_the_second_process() {
    let pool = pair(
        worker(&["bindings:new/card"], 1),
        worker(&["bindings:new/card", "render"], 1),
    );
    let mut leases = FixtureLeases::only(&pool, 0);
    pool.request(Call::Bindings(bindings("new/card"))).unwrap();
    leases.hold(0);
    leases.release(1);
    render(&pool);
    leases.hold(1);
    leases.release(0);
    leases.release(1);
}

#[test]
fn equal_bindings_keep_the_shared_revision_on_both_workers() {
    let pool = pair(
        worker(&["bindings:old/card", "bindings:old/card"], 2),
        worker(&["render"], 1),
    );
    let retained = pool.lock().bindings["g"].clone();
    for _ in 0..2 {
        {
            let _leases = FixtureLeases::only(&pool, 0);
            pool.request(Call::Bindings(bindings("old/card"))).unwrap();
        }
        let state = pool.lock();
        assert!(Arc::ptr_eq(&state.bindings["g"], &retained));
        for slot in state.slots.iter().flatten() {
            assert!(Arc::ptr_eq(&slot.bindings["g"], &retained));
        }
    }
    let _leases = FixtureLeases::only(&pool, 1);
    render(&pool);
}
