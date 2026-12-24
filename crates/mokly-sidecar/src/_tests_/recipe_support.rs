//! Counted worker requests exercise recipe retention through the pool boundary.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::bundle_outcomes::CacheOutcome;
use crate::codec;
use crate::compiled::{CompiledGeneration, RestoreGeneration, ReuseEvidence, UncapturedEvidence};
use crate::fixture_leases::FixtureLeases;
use crate::methods::{Bundle, BundleCapture, BundleRequest, Call, Generation};
use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::pool_state::Slot;
use crate::results;
use crate::source_digests::{SourceDigests, SystemSourceDigests};
use crate::wire::{MethodResult, Request};
use crate::workers::{ClockMock, WorkerMock};

use super::{Recipes, seed_id};

type RestoreAction = Box<dyn FnOnce() + Send>;
type Inputs = BTreeMap<String, Option<String>>;

pub(super) fn settings(entry: &str, evaluation: &str) -> Bundle {
    Bundle {
        vite: false,
        vite_inputs: None,
        evaluation: Some(evaluation.into()),
        entry_files: vec![entry.into()],
        stories_files: Vec::new(),
        instance_name_props: None,
        parts: vec![],
        file_parts: Default::default(),
        source_root: "/repo".into(),
        configuration_directory: ".".into(),
        repository_roots: Vec::new(),
        module_resolution: Default::default(),
    }
}

fn compiled(id: &str, capture: BundleCapture, inputs: Inputs) -> CompiledGeneration {
    let captured = capture == BundleCapture::Full;
    CompiledGeneration {
        toolchain: "fixture".into(),
        metadata_identity: None,
        reuse_evidence: Arc::new(ReuseEvidence {
            uncaptured: (!captured).then_some(UncapturedEvidence::ServeEdit),
            durable: captured,
            complete: captured,
            inputs: Default::default(),
        }),
        identity: id.into(),
        code: "quoted \"code\" with a newline\n and Unicode \u{e9}".repeat(4),
        vite: None,
        runtime_key: "runtime".into(),
        dependency_roots: Vec::new(),
        css_modules: Vec::new(),
        sources: BTreeMap::new(),
        peers: BTreeMap::new(),
        storybook_react: Default::default(),
        storybook_previews: Default::default(),
        root_modules: Default::default(),
        inputs,
        metadata_inputs: BTreeMap::new(),
        input_directories: BTreeMap::new(),
        metadata_directories: BTreeMap::new(),
        unmapped_dependency_directories: None,
    }
}

pub(super) fn envelope_size(entry: &str, id: &str) -> usize {
    envelope_size_with_capture(entry, id, BundleCapture::Full)
}

pub(super) fn envelope_size_with_capture(entry: &str, id: &str, capture: BundleCapture) -> usize {
    codec::encode(&Request {
        id: 1,
        quiet: false,
        call: Call::RestoreGeneration(Box::new(RestoreGeneration {
            generation: seed_id(id),
            params: settings(entry, id),
            modules: Default::default(),
            compiled: Arc::new(compiled(id, capture, Inputs::new())),
        })),
    })
    .unwrap()
    .len()
        - 1
}

pub(super) struct Fixture {
    pub(super) pool: Pool,
    pub(super) calls: Arc<Mutex<Vec<Call>>>,
    pub(super) before_restore: Arc<Mutex<Option<RestoreAction>>>,
    inputs: Arc<Mutex<BTreeMap<String, Inputs>>>,
    _worker: Unimock,
}

impl Fixture {
    pub(super) fn new(bound: usize) -> Self {
        Self::with_digests(bound, Arc::new(SystemSourceDigests))
    }

    /// A fixture whose pool reads current source digests through `digests`.
    pub(super) fn with_digests(bound: usize, digests: Arc<dyn SourceDigests>) -> Self {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let inputs = Arc::new(Mutex::new(BTreeMap::<String, Inputs>::new()));
        let recorded_inputs = inputs.clone();
        let recorded = calls.clone();
        let before_restore = Arc::new(Mutex::new(None::<RestoreAction>));
        let restoring = before_restore.clone();
        let worker = Unimock::new((
            WorkerMock::request
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, request, _| {
                    recorded.lock().unwrap().push(request.call.clone());
                    if matches!(request.call, Call::RestoreGeneration(_)) {
                        let action = restoring.lock().unwrap().take();
                        if let Some(action) = action {
                            action();
                        }
                    }
                    Ok(match &request.call {
                        Call::Bundle(params) => {
                            let id = params.params.evaluation.as_deref().unwrap();
                            MethodResult::Bundle(Box::new(results::Bundle {
                                plan: None,
                                generation: id.into(),
                                compiled: Arc::new(compiled(
                                    id,
                                    params.capture.unwrap_or_default(),
                                    recorded_inputs
                                        .lock()
                                        .unwrap()
                                        .get(id)
                                        .cloned()
                                        .unwrap_or_default(),
                                )),
                                epoch: 0,
                                already_described: false,
                                cache: None,
                                compile_count: 1,
                                modules: Default::default(),
                                unmapped_dependency_directories: None,
                            }))
                        }
                        _ => MethodResult::Empty,
                    })
                })),
            WorkerMock::resident_bytes
                .each_call(matching!())
                .answers(&|_| Ok(0)),
        ));
        let pool = Pool::new(
            Arc::new(Unimock::new(())),
            Arc::new(Unimock::new(
                ClockMock::now_ms.each_call(matching!()).returns(0_u64),
            )),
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
        )
        .with_source_digests(digests);
        {
            let mut state = pool.lock();
            state.recipes = Recipes::new(bound);
            for index in 0..4 {
                state.slots.push(Some(Slot {
                    source_root: "/repo".into(),
                    worker: Box::new(worker.clone()),
                    control: Arc::new(worker.clone()),
                    generations: BTreeMap::new(),
                    maps: Default::default(),
                    described: Default::default(),
                    bindings: BTreeMap::new(),
                    contexts: Default::default(),
                    renders: 0,
                    requests: 1,
                    last_compilation: None,
                }));
                state.available.push_back(index);
            }
        }
        Self {
            pool,
            calls,
            before_restore,
            inputs,
            _worker: worker,
        }
    }

    /// Record the source digests of the compilation that `id` names.
    pub(super) fn record_inputs(&self, id: &str, inputs: &[(&str, Option<&str>)]) {
        self.inputs.lock().unwrap().insert(
            id.into(),
            inputs
                .iter()
                .map(|(path, digest)| ((*path).into(), digest.map(Into::into)))
                .collect(),
        );
    }

    pub(super) fn retained(&self) -> usize {
        self.pool.lock().recipes.len()
    }

    pub(super) fn bundle(&self, entry: &str, id: &str) -> results::Bundle {
        self.bundle_with_capture(entry, id, BundleCapture::Full)
    }

    pub(super) fn bundle_with_capture(
        &self,
        entry: &str,
        id: &str,
        capture: BundleCapture,
    ) -> results::Bundle {
        let MethodResult::Bundle(result) = self
            .pool
            .request(Call::Bundle(BundleRequest {
                preparation: None,
                plan: None,
                params: settings(entry, id),
                capture: Some(capture),
                end_service: false,
            }))
            .unwrap()
        else {
            panic!("expected bundle")
        };
        *result
    }

    pub(super) fn release(&self, entry: &str, id: &str) {
        let result = self.bundle(entry, id);
        self.pool
            .release_generation(&result.generation, result.epoch);
        self.pool.synchronize_releases();
    }

    pub(super) fn probe(&self, entry: &str, id: &str, slot: usize) -> Vec<String> {
        self.probe_with_capture(entry, id, slot, BundleCapture::Full)
    }

    pub(super) fn probe_with_capture(
        &self,
        entry: &str,
        id: &str,
        slot: usize,
        capture: BundleCapture,
    ) -> Vec<String> {
        self.probe_outcome(entry, id, slot, capture).0
    }

    /// The restored identities before one bundle on `slot`, and the `cache` value that the
    /// pool gives it.
    pub(super) fn probe_outcome(
        &self,
        entry: &str,
        id: &str,
        slot: usize,
        capture: BundleCapture,
    ) -> (Vec<String>, Option<CacheOutcome>) {
        let _leases = FixtureLeases::only(&self.pool, slot);
        self.calls.lock().unwrap().clear();
        let probe = self.bundle_with_capture(entry, id, capture);
        let restored = self
            .calls
            .lock()
            .unwrap()
            .iter()
            .filter_map(|call| match call {
                Call::RestoreGeneration(recipe) => Some(recipe.compiled.identity.clone()),
                _ => None,
            })
            .collect();
        self.pool
            .request(Call::Dispose(Generation {
                generation: probe.generation.clone(),
            }))
            .unwrap();
        (restored, probe.cache)
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        self.pool.synchronize_releases();
        self.pool.shutdown().unwrap();
    }
}
