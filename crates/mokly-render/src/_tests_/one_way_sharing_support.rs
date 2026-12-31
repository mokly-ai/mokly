//! A head runtime of Serve over a controlled renderer, with an optional render store on disk.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::render_sources::{
    JavaScriptCatalogue, JavaScriptGeneration, RenderMethod, RenderSource, ResolvedDefinition,
};
use mokly_compare::cache::DiskCache;
use mokly_compare::cache_types::Reporter;
use mokly_compare::render_identity::NativeIdentity;
use mokly_compare::render_pending::{StoreObserver, StoreWarning};
use mokly_compare::render_store::{CAPACITY, CachedDocuments, RenderDisk};
use mokly_compare::render_writer::{DocumentWriter, WriterLimits};
use mokly_compare::render_writer_control::Startup;
use mokly_compare::storage::SystemStorage;
use mokly_git::control::{SystemClock, Token};
use mokly_graph::cache::{MemoryCache, RenderCache};
use mokly_graph::document_store::{DocumentStore, StoreStats};
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_graph::workers::ThreadWorkers;
use mokly_model::catalogue::CatalogueModel;
use mokly_platform::flush::SystemFlush;
use mokly_platform::locks::SystemLocks;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results::Page;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::runtime::Runtime;

/// One Serve process that keeps its documents in the real render store of a directory.
pub(super) struct Serve {
    pub(super) runtime: Runtime,
    pub(super) renders: Receiver<String>,
    pub(super) store: Arc<DocumentWriter>,
    states: Receiver<Result<StoreStats, StoreWarning>>,
}

impl Serve {
    /// Start with an empty render cache and wait for the prepared index of the store.
    pub(super) fn start(directory: &Path) -> Self {
        let cache = memory();
        let (sender, states) = channel();
        let store = Arc::new(DocumentWriter::prepared(
            Arc::new(CachedDocuments::new(
                Arc::new(RenderDisk::new(Arc::new(disk(directory)), CAPACITY)),
                "current".into(),
            )),
            cache.clone(),
            WriterLimits::default(),
            Arc::new(States(Mutex::new(sender))),
            Startup {
                identity: Arc::new(Native),
                context: "version:platform".into(),
            },
        ));
        while states.recv().unwrap().unwrap().sequence == 0 {}
        let (runtime, renders) = head(cache, Some(store.clone()));
        Self {
            runtime,
            renders,
            store,
            states,
        }
    }

    /// Stop after the writer has saved every offered document without a warning.
    pub(super) fn stop(self, saved: usize) {
        assert_eq!(self.store.stats().queued, saved);
        if saved > 0 {
            for state in self.states.try_iter() {
                state.unwrap();
            }
            self.store.resume();
            loop {
                let state = self.states.recv().unwrap().unwrap();
                if (state.queued, state.active) == (0, 0) {
                    break;
                }
            }
        }
        assert_eq!(self.store.stats().writes, saved);
        self.store.shutdown();
        for state in self.states.try_iter() {
            state.unwrap();
        }
    }
}

struct Native;
impl NativeIdentity for Native {
    fn current(&self) -> Option<[u8; 32]> {
        Some([7; 32])
    }
}

struct States(Mutex<Sender<Result<StoreStats, StoreWarning>>>);
impl StoreObserver for States {
    fn state(&self, stats: StoreStats) {
        let _ = self.0.lock().unwrap().send(Ok(stats));
    }
    fn warning(&self, warning: StoreWarning) {
        let _ = self.0.lock().unwrap().send(Err(warning));
    }
}

struct Notices;
impl Reporter for Notices {
    fn opened(&self, _: &Path) {}
}

fn disk(root: &Path) -> DiskCache {
    let cancellation = Arc::new(Token::default());
    DiskCache {
        root: root.to_owned(),
        source_bytes: 1,
        dependency_bytes: 1,
        storage: Arc::new(SystemStorage {
            root: root.to_owned(),
            cancellation: cancellation.clone(),
            flush: Arc::new(SystemFlush),
        }),
        locks: Arc::new(SystemLocks),
        clock: Arc::new(SystemClock::default()),
        cancellation,
        reporter: Arc::new(Notices),
    }
}

pub(super) fn memory() -> Arc<dyn RenderCache> {
    Arc::new(MemoryCache::new(256 * 1024 * 1024, 128 * 1024 * 1024))
}

/// The head runtime that Serve composes, over a pool that renders the name of the generation.
pub(super) fn head(
    cache: Arc<dyn RenderCache>,
    store: Option<Arc<dyn DocumentStore>>,
) -> (Runtime, Receiver<String>) {
    let (render, renders) = channel();
    let render = Mutex::new(render);
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers(&|_, _| Ok(b"export default page".to_vec())),
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.to_path_buf(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            }),
    )));
    let pool = Unimock::new((
        PoolMock::request
            .each_call(matching!(Call::Bindings(_)))
            .answers(&|_, _| Ok(MethodResult::Empty)),
        PoolMock::request
            .each_call(matching!(Call::RenderPage(_)))
            .answers_arc(Arc::new(move |_, call| {
                let Call::RenderPage(call) = call else {
                    unreachable!("the pattern matches page renders only");
                };
                render.lock().unwrap().send(call.generation.clone()).unwrap();
                Ok(MethodResult::Page(Page {
                    html: format!(
                        "<!doctype html><html><head><title>Page</title></head><body>{}</body></html>",
                        call.generation
                    ),
                    resources: vec![], repository_loads: Default::default(),
                }))
            })),
        PoolMock::record_served_render
            .each_call(matching!(_, _))
            .returns(()),
    )).no_verify_in_drop();
    let mut runtime = Runtime::new(
        tree.clone(),
        tree,
        Arc::new(Unimock::new(())),
        Arc::new(pool),
        cache,
        Arc::new(ThreadWorkers::new(1).unwrap()),
        "test".into(),
        None,
    )
    .with_serve_edit_plans()
    .with_stylesheet_watching();
    runtime.document_store = store;
    (runtime, renders)
}

pub(super) fn base_of(head: &Runtime) -> Runtime {
    head.for_base(head.tree.clone(), "test".into(), None)
}

/// One page whose render inputs are equal under every generation and description.
pub(super) fn generation(
    runtime: &Runtime,
    id: &str,
    description: &str,
) -> Arc<dyn RenderGeneration> {
    compiled(runtime, id, description, "equal compilation")
}

/// The page of `generation`, whose stored documents belong to one compilation.
pub(super) fn compiled(
    runtime: &Runtime,
    id: &str,
    description: &str,
    compilation: &str,
) -> Arc<dyn RenderGeneration> {
    let config = ResolvedConfig {
        input: Default::default(),
        modules: Default::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        authored_inputs: vec![],
        roots: vec![],
    };
    let catalogue = PreparedCatalogue {
        model: CatalogueModel {
            entries: vec![
                serde_json::from_value(json!({
                    "metadata":{"path":"page","title":"Page","description":description,"tags":[],
                        "isIndex":false,"rootIndex":0,
                        "source":{"path":"entry.tsx","export":"Entry","line":1,"column":1}},
                    "content":{"kind":"page"}
                }))
                .unwrap(),
            ],
            folders: vec![],
            sources: vec!["entry.tsx".into()],
            color_schemes: vec![],
        },
        javascript: JavaScriptCatalogue {
            entries: BTreeMap::from([(
                "page".into(),
                RenderSource {
                    handle: "entry.tsx#Entry".into(),
                    method: RenderMethod::Page,
                    ..Default::default()
                },
            )]),
            bindings: BTreeMap::from([(
                "entry.tsx#Entry".into(),
                ResolvedDefinition {
                    path: "page".into(),
                    title: "Page".into(),
                },
            )]),
            generation: Some(JavaScriptGeneration {
                id: id.into(),
                persistence_identity: Some(compilation.into()),
                modules: BTreeMap::from([("entry.tsx".into(), vec![])]),
                module_digests: BTreeMap::from([("entry.tsx".into(), Some("equal source".into()))]),
                ..Default::default()
            }),
        },
        inventory: Default::default(),
        templates: BTreeMap::new(),
        documents: BTreeMap::new(),
        slot_fragments: BTreeMap::new(),
        elements: BTreeMap::new(),
        prop_validators: BTreeMap::new(),
        dependency_directories: Default::default(),
        warnings: vec![],
    };
    runtime
        .create(&config)
        .unwrap()
        .prepare(config, catalogue, None)
        .unwrap()
}
