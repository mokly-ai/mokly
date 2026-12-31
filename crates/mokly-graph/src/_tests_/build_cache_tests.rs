//! Generated documents and component fragments share renders only from head to base.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_html::composition::{Composed, ComposerMock};
use mokly_html::fragment::{
    Fragment, FragmentRenderer, FragmentRendererMock, FragmentRequest, RenderKind,
};
use mokly_html::parse;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::catalogue::CatalogueModel;
use mokly_model::namespace;
use mokly_model::usage::CatalogueUsage;
use mokly_source_interface::tree::SourceTreeMock;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::base_files::base_files_tests::files;
use crate::cache::{Artifact, MemoryCache, RenderCache};
use crate::cache_handle::RenderCacheHandle;
use crate::document_store::{DocumentStoreMock, EntryFault, Persistence, ReadOutcome, StoreKey};
use crate::fragments::MemoFragments;
use crate::graph::Graph;
use crate::key::NodeKey;
use crate::render_inputs::RenderKeys;
use crate::session::Session;
use crate::types::RenderGeneration;
use crate::view_validation::ViewValidation;
use crate::workers::ThreadWorkers;

const HEAD: &str = "<p>Working tree</p>";
const BASE: &str = "<p>Historical tree</p>";
const TARGET: &str = "target";

#[test]
fn a_base_generated_document_cannot_supply_a_later_head_read() {
    let cache = RenderCacheHandle::new(Arc::new(MemoryCache::new(1024 * 1024, 0)));
    let (head, head_renders) = side(&cache, HEAD);
    let (base, base_renders) = side(&cache.for_base(files(&[])), BASE);
    let route = head.plans().keys().next().unwrap();
    assert_eq!(head.plans()[route].key, base.plans()[route].key);
    let read = |session: &Session| {
        String::from_utf8(
            session
                .resource_bytes(&namespace::generated(route))
                .unwrap()
                .unwrap(),
        )
        .unwrap()
    };

    assert!(read(&base).contains(BASE));
    assert!(read(&base).contains(BASE));
    let current = read(&head);
    assert!(current.contains(HEAD), "{current}");
    let reused = read(&base);
    assert!(reused.contains(HEAD), "{reused}");
    assert_eq!(base_renders.load(Ordering::Relaxed), 1);
    assert_eq!(head_renders.load(Ordering::Relaxed), 1);
}

#[test]
fn a_base_component_fragment_cannot_supply_a_later_head_read() {
    let cache = RenderCacheHandle::new(Arc::new(MemoryCache::new(1024 * 1024, 0)));
    let keys = Arc::new(RenderKeys::whole(NodeKey("equal inputs".into())));
    let head = fragments(cache.clone(), keys.clone(), HEAD);
    let base = fragments(cache.for_base(files(&[])), keys, BASE);
    let request = FragmentRequest {
        entry_path: "chip".into(),
        entry_title: "Chip".into(),
        handle: "chip.mockup.tsx#chip".into(),
        kind: RenderKind::Component,
        props: Default::default(),
        viewport: Viewport::Mobile,
        color_scheme: ColorScheme::Light,
        ignore_enabled: true,
        slots: Default::default(),
        saved_slots: Default::default(),
        instance_edits: Default::default(),
    };

    assert_eq!(base.render(&request).unwrap().html, BASE);
    assert_eq!(base.render(&request).unwrap().html, BASE);
    assert_eq!(head.render(&request).unwrap().html, HEAD);
    assert_eq!(base.render(&request).unwrap().html, HEAD);
}

#[test]
fn a_base_read_after_head_reuses_the_equal_key_without_rendering() {
    let backing = Arc::new(MemoryCache::new(1024 * 1024, 0));
    let cache = RenderCacheHandle::new(backing.clone());
    let (head, head_renders) = side(&cache, HEAD);
    let (base, base_renders) = side(&cache.for_base(files(&[])), BASE);
    let route = head.plans().keys().next().unwrap();
    assert_eq!(head.plans()[route].key, base.plans()[route].key);

    let current = head.render(route).unwrap();
    let historical = base.render(route).unwrap();
    assert_eq!(historical.bytes, current.bytes);
    assert_eq!(head_renders.load(Ordering::Relaxed), 1);
    assert_eq!(base_renders.load(Ordering::Relaxed), 0);
    assert_eq!(backing.stats().entries, 1);
}

#[test]
fn a_base_slot_uses_its_held_head_render_when_the_head_entry_leaves_the_cache() {
    let backing = Arc::new(MemoryCache::new(1024 * 1024, 0));
    let cache = RenderCacheHandle::new(backing.clone());
    let (head, head_renders) = side(&cache, HEAD);
    let (base, base_renders) = side(&cache.for_base(files(&[])), BASE);
    let route = head.plans().keys().next().unwrap();
    let historical = base.render(route).unwrap();
    let stopped = Arc::new(AtomicBool::new(false));
    let head_reads = ViewValidation::new(stopped.clone());
    let base_reads = ViewValidation::new(stopped);
    let head_slot = head_reads.read_slot(&head, route).unwrap();
    let current = head_reads.comparison_document(route).unwrap();

    let key = &head.plans()[route].key;
    assert!(backing.state.lock().unwrap().full.remove(key).is_some());
    let _base_slot = base_reads
        .read_paired_slot(&base, route, Some(&head_slot))
        .unwrap();
    let reused = base_reads.comparison_document(route).unwrap();
    assert_eq!(reused.bytes, current.bytes);
    assert_eq!(base.render(route).unwrap().bytes, historical.bytes);
    assert_eq!(head_renders.load(Ordering::Relaxed), 1);
    assert_eq!(base_renders.load(Ordering::Relaxed), 1);
}

#[test]
fn a_base_reads_its_own_stored_document_after_a_rejected_head_document() {
    let cache = RenderCacheHandle::new(Arc::new(MemoryCache::new(1024 * 1024, 0)));
    let (mut base, renders) = side(&cache.for_base(files(&[])), HEAD);
    let route = base.plans().keys().next().unwrap().clone();
    let plan = base.plans()[&route].key.clone();
    let shared = StoreKey::new(&plan, "12:native-build");
    let own = StoreKey::new(
        &cache.for_base(files(&[])).entry_key(&plan),
        "12:native-build",
    );
    let stored = Arc::new(Artifact {
        bytes: BASE.into(),
        content_type: "text/html".into(),
        fragment: None,
        document: Some(composed(BASE)),
    });
    Arc::get_mut(&mut base.state).unwrap().inputs.persistence = Some(Persistence {
        javascript: None,
        store: Arc::new(Unimock::new((
            DocumentStoreMock::identity
                .each_call(matching!())
                .returns(Some("native-build".into())),
            DocumentStoreMock::contains
                .each_call(matching!(_))
                .returns(true),
            DocumentStoreMock::load
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| {
                    if key == &shared {
                        ReadOutcome::Rejected(EntryFault::Damaged)
                    } else {
                        assert_eq!(key, &own);
                        ReadOutcome::Hit(stored.clone())
                    }
                }))
                .n_times(2),
        ))),
    });

    assert_eq!(base.render(&route).unwrap().bytes, BASE.as_bytes());
    assert_eq!(renders.load(Ordering::Relaxed), 0);
}

pub(super) fn composed(markup: &str) -> Composed {
    Composed {
        tree: parse::html(DeliveredHtml::document(markup)),
        usage: CatalogueUsage::Unavailable,
        warnings: vec![],
        resources: vec![],
        components: vec![],
        links: vec![],
        repository_loads: Default::default(),
    }
}

fn side(cache: &RenderCacheHandle, markup: &'static str) -> (Session, Arc<AtomicUsize>) {
    composed_side(cache, move || Ok(composed(markup)))
}

pub(super) fn composed_side(
    cache: &RenderCacheHandle,
    compose: impl Fn() -> mokly_html::error::Result<Composed> + Send + Sync + 'static,
) -> (Session, Arc<AtomicUsize>) {
    let renders = Arc::new(AtomicUsize::new(0));
    let calls = renders.clone();
    let catalogue = PreparedCatalogue {
        model: CatalogueModel {
            entries: vec![
                serde_json::from_value(json!({
                    "metadata": {
                        "path": TARGET, "title": "Target", "description": "", "tags": [],
                        "isIndex": false, "rootIndex": 0,
                        "source": {"path": "target.page.html", "line": 1, "column": 1}
                    },
                    "content": {"kind": "page"}
                }))
                .unwrap(),
            ],
            folders: vec![],
            sources: vec![],
            color_schemes: vec![ColorScheme::Light],
        },
        inventory: Default::default(),
        javascript: Default::default(),
        dependency_directories: Default::default(),
        templates: Default::default(),
        documents: Default::default(),
        slot_fragments: Default::default(),
        elements: Default::default(),
        prop_validators: Default::default(),
        warnings: vec![],
    };
    let config = ResolvedConfig {
        input: Default::default(),
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        modules: Default::default(),
        authored_inputs: vec![],
        roots: vec![],
    };
    let graph = Graph {
        inputs: Default::default(),
        tree: Arc::new(Unimock::new(
            SourceTreeMock::digest
                .each_call(matching!(_))
                .answers(&|_, _| Ok("same source".into())),
        )),
        composer: Arc::new(
            Unimock::new(
                ComposerMock::compose
                    .each_call(matching!(_))
                    .answers_arc(Arc::new(move |_, _| {
                        calls.fetch_add(1, Ordering::Relaxed);
                        compose()
                    })),
            )
            .no_verify_in_drop(),
        ),
        stylesheets: Arc::new(Unimock::new(())),
        cache: cache.clone(),
        workers: Arc::new(ThreadWorkers::new(1).unwrap()),
        version: "test".into(),
    };
    (
        graph.prepare_session(config, catalogue, None).unwrap(),
        renders,
    )
}

fn fragments(cache: RenderCacheHandle, keys: Arc<RenderKeys>, html: &'static str) -> MemoFragments {
    MemoFragments::new(
        keys,
        Arc::new(Unimock::new(
            FragmentRendererMock::render
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    Ok(Fragment {
                        html: html.into(),
                        ..Default::default()
                    })
                }))
                .once(),
        )),
        cache,
    )
}
