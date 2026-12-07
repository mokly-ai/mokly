//! Shared fixtures for Serve render-sharing regression tests.

#[path = "serve_render_sharing_store.rs"]
mod store;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
pub(super) use store::StoreDouble;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::render_sources::{
    JavaScriptCatalogue, JavaScriptGeneration, RenderMethod, RenderSource, ResolvedDefinition,
};
use mokly_compare::cache_types::Lease;
use mokly_compare::dependency_types::{Resolved, Tier};
use mokly_graph::cache::MemoryCache;
use mokly_graph::document_store::DocumentStore;
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_graph::workers::ThreadWorkers;
use mokly_model::axes::ColorScheme;
use mokly_model::catalogue::{
    CatalogueModel, EntryContent, EntryMetadata, ModelEntry, SourceLocation, VisualEntry,
};
use mokly_model::controls::ComponentControl;
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::SourceTreeMock;
use unimock::{MockFn, Unimock, matching};

use crate::runtime::Runtime;
use crate::side::BaseSide;

pub(super) const PAGE_ROUTE: &str = "page/index.html";

pub(super) struct Harness {
    pub(super) head: Runtime,
    pub(super) base: Runtime,
    pub(super) cache: Arc<MemoryCache>,
    pub(super) calls: Arc<Mutex<Vec<Call>>>,
    base_rendered: Mutex<Receiver<()>>,
}

impl Harness {
    pub(super) fn new(store: Arc<dyn DocumentStore>) -> Self {
        let cache = Arc::new(MemoryCache::new(1024 * 1024, 0));
        let calls = Arc::new(Mutex::new(Vec::new()));
        let (base_ready, base_rendered) = mpsc::channel();
        let pool = pool(calls.clone(), base_ready);
        let tree = source_tree();
        let dependencies = dependency_tree();
        let head = Runtime::new(
            tree.clone(),
            dependencies.clone(),
            Arc::new(Unimock::new(())),
            pool,
            cache.clone(),
            Arc::new(ThreadWorkers::new(1).unwrap()),
            "test".into(),
            None,
        )
        .with_document_store(store)
        .with_stylesheet_watching()
        .with_serve_edit_plans();
        let base = head.for_base(tree, "test".into(), Some(base_side()));
        Self {
            head,
            base,
            cache,
            calls,
            base_rendered: Mutex::new(base_rendered),
        }
    }

    pub(super) fn wait_for_base_render(&self) {
        self.base_rendered.lock().unwrap().recv().unwrap();
    }

    pub(super) fn generation(
        &self,
        runtime: &Runtime,
        method: RenderMethod,
        id: &str,
    ) -> Arc<dyn RenderGeneration> {
        let config = config();
        let factory: &dyn GraphFactory = runtime;
        factory
            .create(&config)
            .unwrap()
            .prepare(config, catalogue(method, id), None)
            .unwrap()
    }

    pub(super) fn render_counts(&self) -> (usize, usize) {
        let calls = self.calls.lock().unwrap();
        let head = calls
            .iter()
            .filter(|call| render_generation(call) == Some("head-generation"))
            .count();
        let base = calls
            .iter()
            .filter(|call| render_generation(call) == Some("base-generation"))
            .count();
        (head, base)
    }
}

fn config() -> ResolvedConfig {
    ResolvedConfig {
        input: Default::default(),
        modules: Default::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        authored_inputs: vec![],
        roots: vec![],
    }
}

fn catalogue(method: RenderMethod, generation_id: &str) -> PreparedCatalogue {
    let (path, handle, content) = match method {
        RenderMethod::Page => ("page", "entry.tsx#Page", EntryContent::Page),
        RenderMethod::Component => (
            "chip",
            "entry.tsx#Chip",
            EntryContent::Component {
                visual: VisualEntry {
                    color_schemes: vec![ColorScheme::Light],
                    prop_schema: PropSchema::default(),
                    props: Props::new(),
                    controls: BTreeMap::<String, ComponentControl>::new(),
                    control_order: vec![],
                },
                element: Some("app-chip".into()),
                slots: vec![],
                supplied_slots: vec![],
                from_stories: false,
                story: None,
            },
        ),
        RenderMethod::Screen | RenderMethod::Story => unreachable!(),
    };
    PreparedCatalogue {
        model: CatalogueModel {
            entries: vec![ModelEntry {
                metadata: EntryMetadata {
                    path: path.into(),
                    title: path.into(),
                    description: String::new(),
                    tags: vec![],
                    rationale: None,
                    related_docs: vec![],
                    moved_from: None,
                    moved_from_source: None,
                    variant_of: None,
                    is_index: false,
                    source: SourceLocation {
                        path: "entry.tsx".into(),
                        line: 1,
                        column: 1,
                        export: Some(handle.rsplit_once('#').unwrap().1.into()),
                    },
                    root_index: 0,
                },
                content,
            }],
            folders: vec![],
            sources: vec!["entry.tsx".into()],
            color_schemes: vec![ColorScheme::Light],
        },
        inventory: Default::default(),
        templates: BTreeMap::new(),
        documents: BTreeMap::new(),
        slot_fragments: BTreeMap::new(),
        elements: Default::default(),
        prop_validators: BTreeMap::new(),
        javascript: JavaScriptCatalogue {
            bindings: BTreeMap::from([(
                handle.into(),
                ResolvedDefinition {
                    path: path.into(),
                    title: path.into(),
                },
            )]),
            generation: Some(JavaScriptGeneration {
                id: generation_id.into(),
                persistence_identity: Some("same-persistence".into()),
                modules: BTreeMap::from([("entry.tsx".into(), vec![])]),
                module_digests: BTreeMap::from([("entry.tsx".into(), Some("same".into()))]),
                ..Default::default()
            }),
            entries: BTreeMap::from([(
                path.into(),
                RenderSource {
                    handle: handle.into(),
                    method,
                    ..Default::default()
                },
            )]),
        },
        dependency_directories: BTreeSet::new(),
        warnings: vec![],
    }
}

fn pool(
    calls: Arc<Mutex<Vec<Call>>>,
    base_rendered: Sender<()>,
) -> Arc<dyn mokly_sidecar::pool::SidecarPool> {
    Arc::new(Unimock::new(
        PoolMock::request
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, call| {
                let response = match &call {
                    Call::Bindings(_) => MethodResult::Empty,
                    Call::RenderPage(render) => MethodResult::Page(results::Page {
                        html: if render.generation == "head-generation" {
                            "<!doctype html><html><head></head><body>head document</body></html>"
                                .into()
                        } else {
                            "<!doctype html><html><head></head><body>base document</body></html>"
                                .into()
                        },
                        resources: vec![],
                    }),
                    Call::RenderComponent(render) => MethodResult::Render(results::Render {
                        html: if render.render.generation == "head-generation" {
                            "head fragment".into()
                        } else {
                            "base fragment".into()
                        },
                        styles: vec![],
                        markers: vec![],
                        resources: vec![],
                        instances: vec![],
                        slots: vec![],
                    }),
                    _ => MethodResult::Empty,
                };
                let is_base_render = render_generation(&call) == Some("base-generation");
                calls.lock().unwrap().push(call);
                if is_base_render {
                    base_rendered.send(()).unwrap();
                }
                Ok(response)
            })),
    ))
}

fn render_generation(call: &Call) -> Option<&str> {
    match call {
        Call::RenderPage(render) => Some(render.generation.as_str()),
        Call::RenderComponent(render) => Some(render.render.generation.as_str()),
        _ => None,
    }
}

fn source_tree() -> Arc<Unimock> {
    Arc::new(Unimock::new(
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, _| Ok(b"export default page".to_vec())),
    ))
}

/// Only a head graph reads the dependency tree, so a base-only scenario leaves the stub unused.
fn dependency_tree() -> Arc<Unimock> {
    Arc::new(
        Unimock::new(
            SourceTreeMock::project
                .each_call(matching!(_))
                .answers(&|_, _| Ok(None)),
        )
        .no_verify_in_drop(),
    )
}

fn base_side() -> Arc<BaseSide> {
    Arc::new(BaseSide {
        working_root: "/repo".into(),
        sources: Arc::new(Lease {
            directory: "/cache/base".into(),
            guard: Box::new(Unimock::new(())),
        }),
        dependencies: Resolved {
            tier: Tier::Working,
            node_modules: "/repo/node_modules".into(),
            module_resolution: Default::default(),
            warning: None,
            lease: None,
            repository_roots: vec!["/repo".into()],
        },
        cache_namespace: None,
        identity: "base".into(),
    })
}
