//! In-memory generations and worker fixtures for one-shot render counts.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_compare::comparison::Engine;
use mokly_compare::comparison_types::Comparison;
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_css::types::{Bundle, StylesheetBundler, StylesheetRoot};
use mokly_graph::cache::MemoryCache;
use mokly_graph::cache_handle::RenderCacheHandle;
use mokly_graph::graph::Graph;
use mokly_graph::key::NodeKey;
use mokly_graph::types::{DocumentPlan, RenderGeneration, RenderGenerationMock, RenderGraph};
use mokly_graph::workers::{RenderWorkers, ThreadWorkers};
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_html::error::Result;
use mokly_html::parse;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::{CatalogueModel, EntryContent, ModelEntry};
use mokly_model::usage::CatalogueUsage;
use mokly_sidecar::workers::Clock;
use mokly_source_interface::tree::SourceTreeMock;
use serde_json::json;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::cancellation::BuildCancellation;
use crate::cancelled_work::CancellableWorkers;
use crate::static_build::{Phases, PhasesMock};

use super::CountedComparison;

type Counts = Arc<Mutex<Vec<(usize, usize)>>>;

pub(super) struct Command {
    phases: Arc<dyn Phases>,
    pub(super) workers: Arc<dyn RenderWorkers>,
    pub(super) reported: Counts,
    pub(super) cancellation: Arc<BuildCancellation>,
}

impl Command {
    /// A command whose head-only pass reads on this many render worker threads.
    pub(super) fn pass(threads: usize) -> Self {
        let reported: Counts = Arc::default();
        let events = reported.clone();
        let phases = Unimock::new(
            PhasesMock::render_count
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, count| {
                    events.lock().unwrap().push((count.done, count.total));
                })),
        )
        .no_verify_in_drop();
        let cancellation = Arc::new(BuildCancellation::new(Arc::new(FixedClock)));
        Self {
            phases: Arc::new(phases),
            workers: Arc::new(CancellableWorkers {
                inner: Arc::new(ThreadWorkers::new(threads).unwrap()),
                cancellation: cancellation.clone(),
            }),
            reported,
            cancellation,
        }
    }

    pub(super) fn comparison(&self, inner: Arc<dyn Comparison>) -> CountedComparison {
        CountedComparison {
            inner,
            phases: self.phases.clone(),
        }
    }

    pub(super) fn engine(&self) -> CountedComparison {
        self.comparison(Arc::new(Engine {
            moves: Arc::new(Unimock::new(())),
            css: Arc::new(MemoryParsedCss::new(1024)),
        }))
    }

    pub(super) fn generation(
        &self,
        paths: &[&str],
        compose: impl Fn(&str) -> Result<()> + Send + Sync + 'static,
    ) -> Arc<dyn RenderGeneration> {
        let graph = Graph {
            inputs: Default::default(),
            tree: Arc::new(Unimock::new(
                SourceTreeMock::digest
                    .each_call(matching!(_))
                    .answers(&|_, _| Ok("source".into())),
            )),
            composer: Arc::new(Pages(compose)),
            stylesheets: Arc::new(NoStylesheets),
            cache: RenderCacheHandle::new(Arc::new(MemoryCache::new(0, 0))),
            workers: self.workers.clone(),
            version: "test".into(),
        };
        let config = ResolvedConfig {
            input: Default::default(),
            file: "/repo/mokly.config.json".into(),
            repo_root: "/repo".into(),
            modules: Default::default(),
            authored_inputs: Vec::new(),
            roots: Vec::new(),
        };
        let catalogue = PreparedCatalogue {
            model: CatalogueModel {
                entries: paths
                    .iter()
                    .map(|path| ModelEntry {
                        metadata: serde_json::from_value(json!({
                            "path": path, "title": "Page", "description": "", "tags": [],
                            "relatedDocs": [], "isIndex": false, "rootIndex": 0,
                            "source": {"path": format!("{path}.page.html"), "line": 1, "column": 1}
                        }))
                        .unwrap(),
                        content: EntryContent::Page,
                    })
                    .collect(),
                folders: Vec::new(),
                sources: Vec::new(),
                color_schemes: vec![ColorScheme::Light],
            },
            inventory: Default::default(),
            templates: Default::default(),
            documents: Default::default(),
            slot_fragments: Default::default(),
            elements: Default::default(),
            prop_validators: Default::default(),
            javascript: Default::default(),
            dependency_directories: Default::default(),
            warnings: Vec::new(),
        };
        graph.prepare(config, catalogue, None).unwrap()
    }
}

struct NoStylesheets;

impl StylesheetBundler for NoStylesheets {
    fn bundle(&self, root: &StylesheetRoot) -> mokly_css::error::Result<Bundle> {
        panic!("unexpected stylesheet root {}", root.path);
    }
}

struct FixedClock;

impl Clock for FixedClock {
    fn now_ms(&self) -> u64 {
        0
    }
}

struct Pages<F>(F);

impl<F: Fn(&str) -> Result<()> + Send + Sync> Composer for Pages<F> {
    fn compose(&self, request: &ComposeRequest<'_>) -> Result<Composed> {
        (self.0)(&request.entry.metadata.path)?;
        Ok(Composed {
            tree: parse::html(DeliveredHtml::document("<!doctype html><p>Page</p>")),
            usage: CatalogueUsage::Unavailable,
            warnings: Vec::new(),
            resources: Vec::new(),
            components: Vec::new(),
            links: Vec::new(),
        })
    }
}

pub(super) fn plans(routes: &[&str]) -> impl Clause {
    let plans: BTreeMap<_, _> = routes
        .iter()
        .enumerate()
        .map(|(entry, route)| {
            (
                (*route).into(),
                DocumentPlan {
                    resource_key: route.to_string(),
                    route: route.to_string(),
                    key: NodeKey(route.to_string()),
                    entry,
                    viewport: None,
                    color_scheme: ColorScheme::Light,
                    stylesheets: Vec::new(),
                },
            )
        })
        .collect();
    RenderGenerationMock::plans
        .some_call(matching!())
        .returns(plans)
}
