//! Construct one generation while retaining its resource leases and prepared evidence.

use std::collections::BTreeMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::PreparedCatalogue;

use crate::error::{InternalError, Result};
use crate::graph::Graph;
use crate::link_index::LinkIndex;
use crate::link_results::{self, MemoryLinkResults};
use crate::reference_index::MemoryReferenceIndex;
use crate::requests::MemoryRequests;
use crate::session::{Session, SessionInput, State};
use crate::session_proof;

impl Drop for State {
    fn drop(&mut self) {
        for plan in self.plans.values() {
            self.inputs.resources.release(&plan.resource_key);
            self.inputs.closures.release(&plan.key.0);
        }
    }
}

impl Graph {
    /// Prepare a session for callers that drive validation one view at a time.
    pub fn prepare_session(
        &self,
        config: ResolvedConfig,
        catalogue: PreparedCatalogue,
        output: Option<&Path>,
    ) -> Result<Session> {
        match catch_unwind(AssertUnwindSafe(|| {
            self.prepare_generation(config, catalogue, output)
        })) {
            Ok(result) => result,
            Err(_) => Err(InternalError::PreparationPanicked.into()),
        }
    }
}

impl Session {
    pub(crate) fn new(graph: &Graph, input: SessionInput) -> Self {
        let comparison_policy = session_proof::policy(&input);
        let link_index = LinkIndex::new(&input.plans, &input.catalogue.model.entries);
        for plan in input.plans.values() {
            graph.inputs.resources.retain(&plan.resource_key);
            graph.inputs.closures.retain(&plan.key.0);
        }
        let document_keys = input
            .plans
            .values()
            .map(|plan| plan.key.0.clone())
            .collect();
        Self {
            view_pass: None,
            state: Arc::new(State {
                prefetch: Mutex::new(None),
                fresh: Mutex::new(BTreeMap::new()),
                walks: Default::default(),
                anchor_flights: Arc::new(MemoryRequests::default()),
                link_results: Arc::new(MemoryLinkResults::new(link_results::LIMIT)),
                link_index,
                observed: Arc::new(Mutex::new(
                    input
                        .plans
                        .values()
                        .flat_map(|plan| {
                            graph.inputs.resources.paths(&plan.resource_key).into_keys()
                        })
                        .collect(),
                )),
                observer: Arc::new(Mutex::new(None)),
                generation_key: input.generation_key,
                directories: input.directories,
                stylesheet_imports: input.stylesheet_imports,
                stylesheet_resolution_files: input.stylesheet_resolution_files,
                stylesheet_resolution_roots: input.stylesheet_resolution_roots,
                stylesheet_text: input.stylesheet_text,
                document_keys,
                matchers: Arc::new(input.matchers),
                reference_index: Arc::new(MemoryReferenceIndex::new(
                    graph.inputs.style_references.clone(),
                )),
                inputs: graph.inputs.clone(),
                config: Arc::new(input.config),
                catalogue: Arc::new(input.catalogue),
                plans: Arc::new(input.plans),
                resources: Arc::new(input.resources),
                tree: graph.tree.clone(),
                composer: graph.composer.clone(),
                stylesheets: graph.stylesheets.clone(),
                cache: graph.cache.clone(),
                workers: graph.workers.clone(),
                policy: input.policy,
                comparison_policy,
            }),
        }
    }
}
