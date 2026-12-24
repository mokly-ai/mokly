//! A base runtime of Serve reuses head renders and never supplies a head read.

use std::collections::BTreeMap;
use std::sync::mpsc::{Receiver, TryRecvError, channel};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::render_sources::{
    JavaScriptCatalogue, JavaScriptGeneration, RenderMethod, RenderSource, ResolvedDefinition,
};
use mokly_graph::cache::{Artifact, MemoryCache, RenderCache};
use mokly_graph::document_store::{
    DocumentStore, DocumentStoreMock, OfferOutcome, ReadOutcome, StoreKey,
};
use mokly_graph::types::{GraphFactory, RenderGeneration};
use mokly_graph::workers::ThreadWorkers;
use mokly_model::catalogue::CatalogueModel;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results::Page;
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::runtime::Runtime;

const ROUTE: &str = "page/index.html";
const HEAD: &str = "working tree";
const BASE: &str = "historical tree";

#[test]
fn an_early_base_render_cannot_supply_a_later_head_request() {
    let (runtime, renders) = serve_head(memory(), None);
    let head = generation(&runtime, HEAD);
    let base = generation(&base_of(&runtime), BASE);
    assert_eq!(head.plans()[ROUTE].key, base.plans()[ROUTE].key);

    {
        let _early = base.prefetch_comparison().unwrap();
        assert_eq!(renders.recv().unwrap(), BASE);
    }
    assert!(page(base.as_ref()).contains(BASE));
    assert!(page(head.as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Ok(HEAD.into()));

    assert!(page(base.as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Err(TryRecvError::Empty));
}

#[test]
fn a_restarted_head_never_reads_a_stored_base_document_and_a_base_reads_the_stored_head_first() {
    let saved = Arc::new(Mutex::new(BTreeMap::new()));
    let started = || {
        let cache = memory();
        serve_head(cache.clone(), Some(store(cache, saved.clone())))
    };
    let (runtime, renders) = started();
    let base = generation(&base_of(&runtime), BASE);
    assert!(page(base.as_ref()).contains(BASE));
    assert_eq!(renders.try_recv(), Ok(BASE.into()));
    assert_eq!(stored(&saved, BASE), 1);

    let (runtime, renders) = started();
    let base = generation(&base_of(&runtime), BASE);
    assert_eq!(base.uncached_documents(), Vec::<String>::new());
    assert!(page(base.as_ref()).contains(BASE));
    assert_eq!(renders.try_recv(), Err(TryRecvError::Empty));
    assert!(page(generation(&runtime, HEAD).as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Ok(HEAD.into()));
    assert_eq!((stored(&saved, BASE), stored(&saved, HEAD)), (1, 1));

    let (runtime, renders) = started();
    assert!(page(generation(&base_of(&runtime), BASE).as_ref()).contains(HEAD));
    assert!(page(generation(&runtime, HEAD).as_ref()).contains(HEAD));
    assert_eq!(renders.try_recv(), Err(TryRecvError::Empty));
}

type Saved = Arc<Mutex<BTreeMap<StoreKey, Arc<Artifact>>>>;

fn stored(saved: &Saved, side: &str) -> usize {
    saved
        .lock()
        .unwrap()
        .values()
        .filter(|artifact| String::from_utf8_lossy(&artifact.bytes).contains(side))
        .count()
}

fn page(generation: &dyn RenderGeneration) -> String {
    String::from_utf8(generation.render(ROUTE).unwrap().bytes.clone()).unwrap()
}

fn memory() -> Arc<dyn RenderCache> {
    Arc::new(MemoryCache::new(1024 * 1024, 0))
}

/// A store that keeps what the render cache holds under each offered document key, as the
/// writer of the render store does.
fn store(cache: Arc<dyn RenderCache>, saved: Saved) -> Arc<dyn DocumentStore> {
    let (indexed, reads) = (saved.clone(), saved.clone());
    Arc::new(
        Unimock::new((
            DocumentStoreMock::identity
                .each_call(matching!())
                .returns(Some("native".into())),
            DocumentStoreMock::contains
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| {
                    indexed.lock().unwrap().contains_key(key)
                })),
            DocumentStoreMock::load
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| {
                    match reads.lock().unwrap().get(key) {
                        Some(artifact) => ReadOutcome::Hit(artifact.clone()),
                        None => ReadOutcome::Miss,
                    }
                })),
            DocumentStoreMock::offer
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, key, document| {
                    let Some(artifact) = cache.get(&document) else {
                        return OfferOutcome::Dropped;
                    };
                    saved.lock().unwrap().insert(key, artifact);
                    OfferOutcome::Queued
                })),
        ))
        .no_verify_in_drop(),
    )
}

/// The head runtime that Serve composes, over a pool that renders the name of the generation.
fn serve_head(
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
                    resources: vec![],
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

fn base_of(head: &Runtime) -> Runtime {
    head.for_base(head.tree.clone(), "test".into(), None)
}

fn generation(runtime: &Runtime, id: &str) -> Arc<dyn RenderGeneration> {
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
                    "metadata":{"path":"page","title":"Page","description":"","tags":[],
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
                persistence_identity: Some("equal compilation".into()),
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
