//! Prepared and rebuilt stylesheets use each generation's cache identity.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_css::types::{Bundle, StylesheetBundler, StylesheetBundlerMock, StylesheetRoot};
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::base_files::base_files_tests::files;
use crate::cache::{Artifact, MemoryCache, RenderCache};
use crate::cache_handle::RenderCacheHandle;
use crate::closure::GeneratedResources;
use crate::delivery_inputs::DeliveryInputs;
use crate::graph::Graph;
use crate::key::NodeKey;
use crate::session::{Session, SessionInput};
use crate::style_memo_tests::{catalogue, config};
use crate::styles::Matchers;
use crate::stylesheet_keys;
use crate::stylesheet_text::StylesheetTexts;
use crate::types::{RenderGeneration, ResourcePlan};

const ROUTE: &str = "styles/a.css";
const HEAD_CSS: &str = "p { color: red; }\n";
const BASE_CSS: &str = "p { color: blue; }\n";

#[test]
fn rebuilds_an_uncached_stylesheet_through_the_bundler() {
    let calls = Arc::new(AtomicUsize::new(0));
    let recorded_calls = calls.clone();
    let mock = Arc::new(Unimock::new(
        StylesheetBundlerMock::bundle
            .each_call(matching!((root) if root.path == "a.css"))
            .answers_arc(Arc::new(move |_, _| {
                recorded_calls.fetch_add(1, Ordering::Relaxed);
                Ok(bundle(HEAD_CSS))
            })),
    ));
    let generation = stylesheet_session(
        mock,
        Arc::new(MemoryCache::new(0, 0)),
        StylesheetTexts::default(),
    );

    for expected in [1, 2] {
        let bytes = generation.resource(ROUTE).unwrap();
        assert_eq!(
            bytes.as_deref(),
            Some(HEAD_CSS.as_bytes()),
            "read {expected}"
        );
        assert_eq!(calls.load(Ordering::Relaxed), expected, "read {expected}");
    }
}

#[test]
fn reading_a_kept_stylesheet_refills_the_render_cache() {
    let cache = Arc::new(MemoryCache::new(1024 * 1024, 0));
    let mut stylesheet_text = StylesheetTexts::default();
    stylesheet_text.keep(ROUTE, HEAD_CSS);
    let generation = stylesheet_session(Arc::new(Unimock::new(())), cache.clone(), stylesheet_text);

    for read in [1, 2] {
        let bytes = generation.resource(ROUTE).unwrap();
        assert_eq!(bytes.as_deref(), Some(HEAD_CSS.as_bytes()), "read {read}");
    }
    let stats = cache.stats();
    assert_eq!((stats.misses, stats.hits), (1, 1));
}

fn stylesheet_session(
    stylesheets: Arc<dyn StylesheetBundler>,
    cache: Arc<dyn RenderCache>,
    stylesheet_text: StylesheetTexts,
) -> Session {
    let mock = Arc::new(Unimock::new(()));
    let config = config();
    Session::new(
        &Graph {
            inputs: Default::default(),
            tree: mock.clone(),
            composer: mock.clone(),
            stylesheets,
            cache: RenderCacheHandle::new(cache),
            workers: mock.clone(),
            version: "test".into(),
        },
        SessionInput {
            stylesheet_imports: Default::default(),
            stylesheet_resolution: Default::default(),
            stylesheet_text,
            directories: Vec::new(),
            matchers: Matchers::new(&config).unwrap(),
            config,
            catalogue: catalogue(),
            plans: BTreeMap::new(),
            resources: BTreeMap::from([(
                ROUTE.into(),
                ResourcePlan {
                    key: NodeKey("resource".into()),
                    document_key: stylesheet_keys::output(&bundle(HEAD_CSS)),
                    content_type: "text/css; charset=utf-8".into(),
                    root: StylesheetRoot {
                        path: "a.css".into(),
                        vite_folder: None,
                        stylesheets: vec!["a.css".into()],
                        excluded: Default::default(),
                        local_css: true,
                        postcss: None,
                    },
                    asset: None,
                },
            )]),
            policy: mock,
            generation_key: "generation".into(),
        },
    )
}

#[test]
fn prepared_stylesheets_keep_their_own_output_when_the_shared_cache_refills() {
    let cache = Arc::new(MemoryCache::new(8192, 0));
    let head_cache = RenderCacheHandle::new(cache.clone());
    let mut head = prepare_stylesheet("head", HEAD_CSS, head_cache.clone());
    let mut base = prepare_stylesheet("base", BASE_CSS, head_cache.for_base(files(&[])));
    assert_eq!(
        head.state.resources[ROUTE].key,
        base.state.resources[ROUTE].key
    );
    assert_ne!(
        head.state.resources[ROUTE].document_key,
        base.state.resources[ROUTE].document_key
    );
    for (generation, css) in [(&head, HEAD_CSS), (&base, BASE_CSS)] {
        assert_eq!(
            generation.resource(ROUTE).unwrap().as_deref(),
            Some(css.as_bytes())
        );
    }
    assert_eq!(cache.stats().entries, 2);

    for index in [1, 2] {
        cache.insert(
            NodeKey(format!("other-{index}")),
            Arc::new(Artifact {
                bytes: vec![0; 5000],
                document: None,
                fragment: None,
                content_type: "application/octet-stream".into(),
            }),
        );
    }
    for generation in [&mut head, &mut base] {
        assert!(!cache.contains(&generation.state.resources[ROUTE].document_key));
        Arc::get_mut(&mut generation.state).unwrap().stylesheet_text = StylesheetTexts::new(0);
    }

    for (generation, css) in [
        (&head, HEAD_CSS),
        (&base, BASE_CSS),
        (&head, HEAD_CSS),
        (&base, BASE_CSS),
    ] {
        assert_eq!(
            generation.resource(ROUTE).unwrap().as_deref(),
            Some(css.as_bytes())
        );
    }
    let stats = cache.stats();
    assert_eq!((stats.misses, stats.hits), (2, 4));
}

#[test]
fn a_rebuild_that_changes_the_output_identity_cannot_refill_the_cache() {
    let cache = Arc::new(MemoryCache::new(8192, 0));
    let stylesheets = Arc::new(Unimock::new(
        StylesheetBundlerMock::bundle
            .some_call(matching!((root) if root.path == "a.css"))
            .returns(Ok(bundle(BASE_CSS)))
            .once(),
    ));
    let generation = stylesheet_session(stylesheets, cache.clone(), StylesheetTexts::new(0));

    let rebuilt = generation.resource(ROUTE).unwrap();
    assert_eq!(rebuilt.as_deref(), Some(BASE_CSS.as_bytes()));
    assert_eq!(cache.stats().entries, 0);
}

#[test]
fn a_settled_lookup_directory_replaces_the_names_of_its_stylesheets() {
    let directory = |name: &str| BTreeMap::from([("shared".into(), BTreeSet::from([name.into()]))]);
    let kept = Bundle {
        resolution_directories: directory("kept.css"),
        ..bundle(HEAD_CSS)
    };
    let stylesheets = Unimock::new((
        StylesheetBundlerMock::bundle
            .some_call(matching!((root) if root.path == "a.css"))
            .returns(Ok(kept)),
        StylesheetBundlerMock::settle
            .some_call(matching!())
            .returns(Ok(directory("settled.css"))),
    ));
    let cache = RenderCacheHandle::new(Arc::new(MemoryCache::new(8192, 0)));
    let generation = prepare_with(Arc::new(stylesheets), "head", cache);
    assert_eq!(
        generation.stylesheet_resolution().directories,
        directory("settled.css")
    );
}

fn prepare_stylesheet(side: &str, css: &'static str, cache: RenderCacheHandle) -> Session {
    let stylesheets = Arc::new(Unimock::new(
        StylesheetBundlerMock::bundle
            .each_call(matching!((root) if root.path == "a.css"))
            .answers_arc(Arc::new(move |_, _| Ok(bundle(css))))
            .n_times(2),
    ));
    prepare_with(stylesheets, side, cache)
}

fn prepare_with(
    stylesheets: Arc<dyn StylesheetBundler>,
    side: &str,
    cache: RenderCacheHandle,
) -> Session {
    let mut config = config();
    config.repo_root.push(side);
    config.file = config.repo_root.join("mokly.config.json");
    let source = config.repo_root.join("a.css");
    let tree = Arc::new(Unimock::new(
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                assert_eq!(path, source);
                Ok(Some(Node {
                    identity: path.to_path_buf(),
                    lexical_kind: FileKind::File,
                    kind: FileKind::File,
                }))
            })),
    ));
    let unused = Arc::new(Unimock::new(()));
    let graph = Graph {
        inputs: DeliveryInputs {
            stylesheet_roots: vec![StylesheetRoot {
                path: "a.css".into(),
                vite_folder: None,
                stylesheets: vec!["a.css".into()],
                excluded: Default::default(),
                local_css: false,
                postcss: None,
            }],
            ..Default::default()
        },
        tree,
        composer: unused.clone(),
        stylesheets,
        cache,
        workers: unused,
        version: "test".into(),
    };
    graph.prepare_session(config, catalogue(), None).unwrap()
}

fn bundle(css: &str) -> Bundle {
    Bundle {
        resolution_files: Default::default(),
        resolution_directories: Default::default(),
        resolution_roots: Default::default(),
        read_evidence: Default::default(),
        route: ROUTE.into(),
        css: css.into(),
        assets: Default::default(),
        css_modules: Default::default(),
        css_module_named_exports: Default::default(),
        inputs: BTreeMap::from([("a.css".into(), b"p { color: inherit; }".to_vec())]),
        imported_by: Default::default(),
        repository_aliases: Default::default(),
        import_links: Default::default(),
        delivered: Default::default(),
        dependency_digests: Default::default(),
        plugin_inputs: Default::default(),
        directories: Vec::new(),
    }
}
