//! An eager call of a PostCSS context reaches the process that holds the context.

use std::sync::{Arc, Mutex};
use std::thread;

use unimock::{MockFn, Unimock, matching};

use crate::methods::{Bundle, BundleRequest, Call, ProcessCss};
use crate::pool::{Pool, SidecarPool};
use crate::pool_admission::PoolCapacity;
use crate::pool_options::{Launch, PoolOptions};
use crate::pool_state::Hold;
use crate::postcss_preparation::PostcssPreparation;
use crate::wire::MethodResult;
use crate::workers::{ControlMock, FactoryMock, Spawned, WorkerMock};

/// The spawn number of the process and the context of each request that a process receives.
type Received = Arc<Mutex<Vec<(usize, &'static str, Option<String>)>>>;

/// A pool of three slots whose processes answer every request with an empty result.
fn pool(received: Received) -> Pool {
    let spawned = Arc::new(Mutex::new(0));
    let factory = Unimock::new(
        FactoryMock::spawn
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                let process = {
                    let mut count = spawned.lock().unwrap();
                    *count += 1;
                    *count
                };
                let received = received.clone();
                let worker = Unimock::new((
                    WorkerMock::handshake
                        .next_call(matching!(30_000))
                        .returns(Ok(())),
                    WorkerMock::request
                        .each_call(matching!(_, _))
                        .answers_arc(Arc::new(move |_, request, _| {
                            let method = match request.call {
                                Call::Bundle(_) => "bundle",
                                Call::PrepareContext(_) => "prepareContext",
                                Call::ProcessCss(_) => "processCss",
                                _ => panic!("unexpected call"),
                            };
                            let context = request.call.postcss_context().map(str::to_owned);
                            received.lock().unwrap().push((process, method, context));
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
            size: 3.try_into().unwrap(),
            timeout_ms: None,
        },
    )
}

fn stylesheet(context: &str) -> Call {
    Call::ProcessCss(ProcessCss {
        source_root: "/base".into(),
        context: context.into(),
        repository_roots: vec![],
        module_resolution: Default::default(),
        postcss: "postcss.mjs".into(),
        source_path: "style.css".into(),
        text: String::new(),
    })
}

fn prepared_bundle(context: &str) -> Call {
    Call::Bundle(BundleRequest {
        params: Bundle {
            evaluation: None,
            entry_files: vec!["entry.ts".into()],
            parts: vec![],
            file_parts: Default::default(),
            stories_files: vec![],
            instance_name_props: None,
            source_root: "/base".into(),
            configuration_directory: ".".into(),
            repository_roots: vec![],
            module_resolution: Default::default(),
            vite: false,
            vite_inputs: None,
        },
        capture: None,
        plan: None,
        preparation: Some(PostcssPreparation {
            context: context.into(),
            modules: vec!["postcss.mjs".into()],
        }),
        end_service: false,
        expected_writes: None,
        main_folders: None,
    })
}

fn eager(pool: &Pool, call: Call) {
    let claim = pool
        .try_eager_claim(&call)
        .unwrap()
        .expect("an eager claim");
    pool.request_claimed(call, &claim).unwrap();
}

/// Start two processes of the base root, so that an unbound context has a choice.
fn two_processes(pool: &Pool) {
    let held = stylesheet("held");
    let claim = pool
        .try_eager_claim(&held)
        .unwrap()
        .expect("an eager claim");
    pool.request(stylesheet("other")).unwrap();
    pool.request_claimed(held, &claim).unwrap();
}

/// The processes that received a request of `method` for the context `attempt`, in order.
fn processes(received: &Received, method: &str) -> Vec<usize> {
    received
        .lock()
        .unwrap()
        .iter()
        .filter(|(_, called, context)| *called == method && context.as_deref() == Some("attempt"))
        .map(|(process, ..)| *process)
        .collect()
}

#[test]
fn an_eager_stylesheet_reaches_the_process_of_its_prepared_bundle() {
    let received = Received::default();
    let pool = pool(received.clone());
    two_processes(&pool);
    eager(&pool, prepared_bundle("attempt"));
    eager(&pool, stylesheet("attempt"));
    pool.abort().unwrap();
    let spawned = received
        .lock()
        .unwrap()
        .iter()
        .map(|(process, ..)| *process)
        .max();
    assert_eq!(
        spawned,
        Some(2),
        "two processes of the base root: {received:?}"
    );
    assert_eq!(
        processes(&received, "prepareContext").len(),
        1,
        "{received:?}"
    );
    assert_eq!(
        processes(&received, "processCss"),
        processes(&received, "prepareContext"),
        "{received:?}"
    );
}

#[test]
fn another_call_of_a_claimed_context_waits_for_the_claimed_slot() {
    assert_eq!(processes_of_a_claimed_context(false), [1, 1]);
}

#[test]
fn a_release_of_a_claimed_context_keeps_it_on_the_claimed_slot() {
    assert_eq!(processes_of_a_claimed_context(true), [1, 1]);
}

/// The processes of a claimed call and of another call of its context, which starts first. The
/// caller can release the context between the claim and these calls.
fn processes_of_a_claimed_context(released: bool) -> Vec<usize> {
    let received = Received::default();
    let pool = pool(received.clone());
    let claimed = stylesheet("attempt");
    let claim = pool
        .try_eager_claim(&claimed)
        .unwrap()
        .expect("an eager claim");
    if released {
        pool.release_context("attempt");
    }
    thread::scope(|scope| {
        scope.spawn(|| pool.request(stylesheet("attempt")).unwrap());
        {
            let state = pool.lock();
            let _state = pool
                .ready
                .wait_while(state, |state| {
                    let live = state
                        .affinity
                        .get("attempt")
                        .is_some_and(|affinity| affinity.hold == Hold::Live);
                    state.waiting.is_empty() && !live
                })
                .unwrap();
        }
        pool.request_claimed(claimed, &claim).unwrap();
    });
    pool.abort().unwrap();
    processes(&received, "processCss")
}

#[test]
fn an_unused_claim_frees_the_context_that_it_bound() {
    let pool = pool(Received::default());
    let unused = pool.try_eager_claim(&stylesheet("attempt")).unwrap();
    assert!(unused.is_some());
    drop(unused);
    assert!(!pool.lock().affinity.contains_key("attempt"));
    let answer = pool.request(stylesheet("attempt")).unwrap();
    pool.abort().unwrap();
    assert!(matches!(answer, MethodResult::Empty));
}

#[test]
fn an_unused_claim_keeps_the_process_of_a_live_context() {
    let received = Received::default();
    let pool = pool(received.clone());
    two_processes(&pool);
    eager(&pool, stylesheet("attempt"));
    let unused = pool.try_eager_claim(&stylesheet("attempt")).unwrap();
    assert!(unused.is_some());
    drop(unused);
    pool.request(stylesheet("attempt")).unwrap();
    pool.abort().unwrap();
    let processes = processes(&received, "processCss");
    assert_eq!(processes, [processes[0]; 2]);
}

#[test]
fn an_unused_claim_frees_a_live_context_that_its_caller_released() {
    let pool = pool(Received::default());
    eager(&pool, stylesheet("attempt"));
    let unused = pool.try_eager_claim(&stylesheet("attempt")).unwrap();
    assert!(unused.is_some());
    pool.release_context("attempt");
    drop(unused);
    let bound = pool.lock().affinity.contains_key("attempt");
    pool.abort().unwrap();
    assert!(!bound, "no slot keeps a released context");
}
