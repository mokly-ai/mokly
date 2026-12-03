//! Lossless stylesheet storage admits only text that fits the remaining budget.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_css::types::{Bundle, StylesheetBundlerMock, StylesheetRoot};
use unimock::{MockFn, Unimock, matching};

use crate::cache::MemoryCache;
use crate::closure::GeneratedResources;
use crate::graph::Graph;
use crate::key::NodeKey;
use crate::session::{Session, SessionInput};
use crate::style_memo_tests::{catalogue, config};
use crate::styles::Matchers;
use crate::types::ResourcePlan;

use super::StylesheetTexts;

const ROUTE: &str = "styles/a.css";

#[test]
fn keeps_stylesheet_bytes_and_digest() {
    let mut texts = StylesheetTexts::new(384);
    texts.keep("styles/a.css", "p { color: red; }\n");

    assert_eq!(
        texts.text("styles/a.css").as_deref(),
        Some(b"p { color: red; }\n".as_slice())
    );
    assert_eq!(
        texts
            .get("styles/a.css")
            .map(|stylesheet| stylesheet.digest),
        Some("e3cb12cb52fed2918132bdd7428839eb305c5e27758619a90307a752e2a87b9c".into())
    );
}

#[test]
fn keeps_a_stylesheet_at_the_exact_limit_and_rejects_one_byte_below() {
    // On 64-bit targets, the entry, route, digest and zlib text take 64 + 12 + 64 + 26 = 166 bytes.
    let mut fits = StylesheetTexts::new(166);
    fits.keep(ROUTE, "p { color: red; }\n");
    assert_eq!(
        fits.text(ROUTE).as_deref(),
        Some(b"p { color: red; }\n".as_slice())
    );

    let mut short = StylesheetTexts::new(165);
    short.keep(ROUTE, "p { color: red; }\n");
    assert!(short.get(ROUTE).is_none());
}

#[test]
fn rebuilds_an_uncached_stylesheet_through_the_bundler() {
    let calls = Arc::new(AtomicUsize::new(0));
    let recorded_calls = calls.clone();
    let mock = Arc::new(Unimock::new(
        StylesheetBundlerMock::bundle
            .each_call(matching!((root) if root.path == "a.css"))
            .answers_arc(Arc::new(move |_, _| {
                recorded_calls.fetch_add(1, Ordering::Relaxed);
                Ok(Bundle {
                    resolution_files: Default::default(),
                    resolution_roots: Default::default(),
                    read_evidence: Default::default(),
                    route: ROUTE.into(),
                    css: "p { color: red; }\n".into(),
                    assets: Default::default(),
                    css_modules: Default::default(),
                    inputs: Default::default(),
                    imported_by: Default::default(),
                    repository_aliases: Default::default(),
                    dependency_digests: Default::default(),
                    plugin_inputs: Default::default(),
                    directories: Vec::new(),
                })
            })),
    ));
    let config = config();
    let generation = Session::new(
        &Graph {
            inputs: Default::default(),
            tree: mock.clone(),
            composer: mock.clone(),
            stylesheets: mock.clone(),
            cache: Arc::new(MemoryCache::new(0, 0)),
            workers: mock.clone(),
            version: "test".into(),
        },
        SessionInput {
            stylesheet_imports: Default::default(),
            stylesheet_resolution_files: Default::default(),
            stylesheet_resolution_roots: Default::default(),
            stylesheet_text: StylesheetTexts::default(),
            directories: Vec::new(),
            matchers: Matchers::new(&config).unwrap(),
            config,
            catalogue: catalogue(),
            plans: BTreeMap::new(),
            resources: BTreeMap::from([(
                ROUTE.into(),
                ResourcePlan {
                    key: NodeKey("resource".into()),
                    document_key: NodeKey("document".into()),
                    content_type: "text/css; charset=utf-8".into(),
                    root: StylesheetRoot {
                        path: "a.css".into(),
                        stylesheets: vec!["a.css".into()],
                        excluded: Default::default(),
                        local_css: true,
                    },
                    asset: None,
                },
            )]),
            policy: mock,
            generation_key: "generation".into(),
        },
    );

    for expected in [1, 2] {
        let bytes = generation.resource(ROUTE).unwrap();
        assert_eq!(
            bytes.as_deref(),
            Some(b"p { color: red; }\n".as_slice()),
            "read {expected}"
        );
        assert_eq!(calls.load(Ordering::Relaxed), expected, "read {expected}");
    }
}

#[test]
fn skips_a_stylesheet_over_the_remaining_limit_and_keeps_a_later_smaller_one() {
    let mut texts = StylesheetTexts::new(384);
    texts.keep("styles/first.css", "a{color:red}");
    texts.keep(
        "styles/large.css",
        "article[data-kind='example'] > .notice:focus-visible { \
         background: linear-gradient(90deg, #569bd2, #ba4c21); \
         border-radius: 12px 8px 24px 13px; \
         box-shadow: 3px 6px 11px rgb(24 58 102 / 45%); \
         font-family: Georgia, serif; }",
    );
    texts.keep("styles/smaller.css", "b{margin:0}");

    assert_eq!(
        texts.text("styles/smaller.css").as_deref(),
        Some(b"b{margin:0}".as_slice())
    );
    assert_eq!(
        texts.text("styles/first.css").as_deref(),
        Some(b"a{color:red}".as_slice())
    );
    assert!(texts.get("styles/large.css").is_none());
    assert_eq!(texts.text("styles/large.css"), None);
}
