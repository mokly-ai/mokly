//! Lossless stylesheet storage admits only text that fits the remaining budget.

use std::collections::BTreeMap;
use std::io::{self, Read};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_css::types::{Bundle, StylesheetBundler, StylesheetBundlerMock, StylesheetRoot};
use unimock::{MockFn, Unimock, matching};

use crate::cache::{MemoryCache, RenderCache};
use crate::closure::GeneratedResources;
use crate::graph::Graph;
use crate::key::NodeKey;
use crate::session::{Session, SessionInput};
use crate::style_memo_tests::{catalogue, config};
use crate::styles::Matchers;
use crate::types::ResourcePlan;

use super::{StylesheetTexts, compress_within};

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
fn oversized_compressed_stylesheet_stops_reading_early() {
    let total = 4 * 1024 * 1024;
    let mut input = CountingNoise {
        state: 1,
        total,
        bytes_read: 0,
    };

    assert_eq!(compress_within(&mut input, 4 * 1024), None);
    // The encoder buffers tens of KiB before it writes. One eighth leaves ample room.
    assert!(
        input.bytes_read <= total / 8,
        "encoder read {} bytes with a 4 KiB output limit",
        input.bytes_read
    );
}

struct CountingNoise {
    state: u32,
    total: usize,
    bytes_read: usize,
}

impl Read for CountingNoise {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        let length = buffer.len().min(self.total - self.bytes_read);
        for byte in &mut buffer[..length] {
            self.state ^= self.state << 13;
            self.state ^= self.state >> 17;
            self.state ^= self.state << 5;
            *byte = self.state.to_le_bytes()[0];
        }
        self.bytes_read += length;
        Ok(length)
    }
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
                    css_module_named_exports: Default::default(),
                    inputs: Default::default(),
                    imported_by: Default::default(),
                    repository_aliases: Default::default(),
                    dependency_digests: Default::default(),
                    plugin_inputs: Default::default(),
                    directories: Vec::new(),
                })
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
            Some(b"p { color: red; }\n".as_slice()),
            "read {expected}"
        );
        assert_eq!(calls.load(Ordering::Relaxed), expected, "read {expected}");
    }
}

#[test]
fn reading_a_kept_stylesheet_refills_the_render_cache() {
    let cache = Arc::new(MemoryCache::new(1024 * 1024, 0));
    let mut stylesheet_text = StylesheetTexts::default();
    stylesheet_text.keep(ROUTE, "p { color: red; }\n");
    let generation = stylesheet_session(Arc::new(Unimock::new(())), cache.clone(), stylesheet_text);

    for read in [1, 2] {
        let bytes = generation.resource(ROUTE).unwrap();
        assert_eq!(
            bytes.as_deref(),
            Some(b"p { color: red; }\n".as_slice()),
            "read {read}"
        );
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
            cache,
            workers: mock.clone(),
            version: "test".into(),
        },
        SessionInput {
            stylesheet_imports: Default::default(),
            stylesheet_resolution_files: Default::default(),
            stylesheet_resolution_roots: Default::default(),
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
                    document_key: NodeKey("document".into()),
                    content_type: "text/css; charset=utf-8".into(),
                    root: StylesheetRoot {
                        path: "a.css".into(),
                        vite_folder: None,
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
    )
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
