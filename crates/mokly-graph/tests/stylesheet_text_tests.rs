//! Generated stylesheets survive render cache misses without another bundle call.

use std::fs;
use std::io::Read;
use std::sync::{Arc, Mutex};

use flate2::read::ZlibDecoder;
use mokly_catalogue::config::{ConfigLoader, Loader};
use mokly_catalogue::discovery::Discoverer;
use mokly_catalogue::preparation::{Builder, CatalogueBuilder};
use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::compiler::Compiler;
use mokly_css::resolver::SourceResolver;
use mokly_css::types::{Bundle, IdentityProcessor, StylesheetBundler, StylesheetRoot};
use mokly_graph::cache::MemoryCache;
use mokly_graph::cache_handle::RenderCacheHandle;
use mokly_graph::closure::GeneratedResources;
use mokly_graph::graph::Graph;
use mokly_graph::source_snapshot::SourceSnapshot;
use mokly_graph::types::RenderGraph;
use mokly_graph::workers::ThreadWorkers;
use mokly_html::composition::HtmlComposer;
use mokly_html::fragment::DeferredFragments;
use mokly_model::material;
use mokly_source_interface::tree::SourceTree;
use tempfile::TempDir;

#[path = "support/definitions.rs"]
mod definitions;

struct RecordingStylesheets {
    compiler: Compiler,
    outputs: Mutex<Vec<String>>,
}

impl StylesheetBundler for RecordingStylesheets {
    fn bundle(&self, root: &StylesheetRoot) -> mokly_css::error::Result<Bundle> {
        let bundle = self.compiler.bundle(root)?;
        self.outputs.lock().unwrap().push(bundle.css.clone());
        Ok(bundle)
    }
}

#[test]
fn serves_kept_stylesheet_after_render_cache_misses_without_rebundling() {
    let directory = TempDir::new().unwrap();
    let root = directory.path();
    fs::create_dir_all(root.join("specs")).unwrap();
    fs::write(
        root.join("mokly.config.json"),
        r#"{"stylesheets":[{"match":"**","stylesheets":["a.css"]}]}"#,
    )
    .unwrap();
    fs::write(
        root.join("specs/home.screen.html"),
        "---\ntitle: Home\n---\n<p>Home</p>",
    )
    .unwrap();
    fs::write(root.join("a.css"), "p { color: red }").unwrap();

    let tree: Arc<dyn SourceTree> = Arc::new(WorkingTree);
    let config = Loader { tree: tree.clone() }.load(root, None).unwrap();
    let prepared = Builder {
        tree: tree.clone(),
        discovery: Arc::new(Discoverer { tree: tree.clone() }),
        definitions: Arc::new(definitions::EmptyDefinitions),
    }
    .prepare(&config, None)
    .unwrap();
    let tree: Arc<dyn SourceTree> = Arc::new(SourceSnapshot::new(tree));
    let stylesheets = Arc::new(RecordingStylesheets {
        compiler: Compiler {
            tree: tree.clone(),
            repo_root: config.repo_root.clone(),
            resolution: Default::default(),
            resolver: Arc::new(SourceResolver {
                settings: Default::default(),
                tree: tree.clone(),
                repo_root: config.repo_root.clone(),
            }),
            processor: Arc::new(IdentityProcessor),
        },
        outputs: Mutex::new(Vec::new()),
    });
    let graph = Graph {
        inputs: Default::default(),
        tree,
        composer: Arc::new(HtmlComposer {
            fragments: Arc::new(DeferredFragments),
        }),
        stylesheets: stylesheets.clone(),
        cache: RenderCacheHandle::new(Arc::new(MemoryCache::new(0, 0))),
        workers: Arc::new(ThreadWorkers::new(2).unwrap()),
        version: "fixture".into(),
    };
    let generation = graph.prepare(config, prepared, None).unwrap();
    let routes = generation.resource_routes();
    assert_eq!(routes.len(), 1);
    let route = &routes[0];
    let prepared_outputs = stylesheets.outputs.lock().unwrap().clone();
    assert_eq!(prepared_outputs.len(), 1);
    let css = prepared_outputs[0].as_bytes();

    for _ in 0..2 {
        let bytes = GeneratedResources::resource(generation.as_ref(), route).unwrap();
        assert_eq!(bytes.as_deref(), Some(css));
    }
    assert_eq!(
        stylesheets.outputs.lock().unwrap().len(),
        1,
        "resource reads must reuse the prepared CSS"
    );
    let kept = generation.kept_stylesheet(route).unwrap();
    assert_eq!(kept.digest, material::digest(css));
    let mut decoded = Vec::new();
    ZlibDecoder::new(kept.encoded.as_ref())
        .read_to_end(&mut decoded)
        .unwrap();
    assert_eq!(decoded, css);
}
