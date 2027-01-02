//! Evicted stylesheet results replay the sources captured before definition evaluation.

use std::collections::BTreeMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use mokly_catalogue::config_types::{Config, ResolvedConfig, ResolvedModules};
use mokly_catalogue::definition_provider::DefinitionProvider;
use mokly_css::types::StylesheetRoot;
use mokly_graph::cache::MemoryCache;
use mokly_sidecar::compiled::{CompiledGeneration, ReuseEvidence};
use mokly_sidecar::definitions::Definitions;
use mokly_sidecar::methods::Call;
use mokly_sidecar::pool::PoolMock;
use mokly_sidecar::results::{Bundle, Module};
use mokly_sidecar::wire::MethodResult;
use mokly_source_interface::tree::{FileKind, Node, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::runtime::Runtime;
use crate::stylesheet_store::StylesheetCache;

#[test]
fn retained_definition_compilers_keep_their_original_bytes_after_cache_eviction() {
    let changed = Arc::new(AtomicBool::new(false));
    let reads = Arc::new(AtomicUsize::new(0));
    let tree = Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers(&|_, path| {
                Ok(Some(Node {
                    identity: path.into(),
                    lexical_kind: if path.extension().is_some() {
                        FileKind::File
                    } else {
                        FileKind::Directory
                    },
                    kind: if path.extension().is_some() {
                        FileKind::File
                    } else {
                        FileKind::Directory
                    },
                }))
            }),
        SourceTreeMock::read
            .each_call(matching!(_))
            .answers_arc(Arc::new({
                let changed = changed.clone();
                let reads = reads.clone();
                move |_, path| {
                    assert_eq!(path, Path::new("/repo/main.css"));
                    reads.fetch_add(1, Ordering::SeqCst);
                    Ok(if changed.load(Ordering::SeqCst) {
                        b"a {color: blue}".to_vec()
                    } else {
                        b"a {color: red}".to_vec()
                    })
                }
            })),
    )));
    let pool = Arc::new(Unimock::new((
        PoolMock::release_generation
            .next_call(matching!("bundle", 0))
            .returns(()),
        PoolMock::request
            .each_call(matching!(_))
            .answers(&|_, call| {
                Ok(match call {
                    Call::Bundle(_) => MethodResult::Bundle(Box::new(Bundle {
                        read_states: None,
                        plan: None,
                        cache: None,
                        reused: false,
                        unmapped_dependency_directories: None,
                        epoch: 0,
                        already_described: false,
                        compiled: Arc::new(CompiledGeneration {
                            toolchain: "fixture".into(),
                            content_inputs: None,
                            metadata_identity: None,
                            reuse_evidence: Arc::new(ReuseEvidence {
                                uncaptured: None,
                                durable: true,
                                complete: true,
                                inputs: Default::default(),
                            }),
                            identity: "bundle".into(),
                            code: "module.exports={}".into(),
                            vite: None,
                            runtime_key: "fixture-runtime".into(),
                            dependency_roots: Vec::new(),
                            css_modules: Vec::new(),
                            sources: BTreeMap::new(),
                            peers: BTreeMap::new(),
                            storybook_react: Default::default(),
                            storybook_previews: Default::default(),
                            root_modules: Default::default(),
                            import_links: Vec::new(),
                            inputs: BTreeMap::new(),
                            metadata_inputs: BTreeMap::new(),
                            input_directories: BTreeMap::new(),
                            metadata_directories: BTreeMap::new(),
                            template_imports: Vec::new(),
                            template_starts: Default::default(),
                            passed_folders: Default::default(),
                            limited_places: Default::default(),
                            unmapped_dependency_directories: None,
                        }),
                        generation: "bundle".into(),

                        modules: vec![
                            Module {
                                package_import: None,
                                value_imports: None,
                                path: "renderer.tsx".into(),
                                imports: vec!["main.css".into()],
                                digest: Some("source".into()),
                                imported_asset: None,
                                linked_names: None,
                            },
                            Module {
                                package_import: None,
                                value_imports: None,
                                path: "main.css".into(),
                                imports: vec![],
                                digest: Some("css".into()),
                                imported_asset: None,
                                linked_names: None,
                            },
                        ]
                        .into(),
                    })),
                    Call::CssModules(_) | Call::Dispose(_) => MethodResult::Empty,
                    Call::Describe(_) => MethodResult::Definitions(Definitions {
                        screens: vec![],
                        pages: vec![],
                        use_cases: vec![],
                        folders: vec![],
                        components: vec![],
                        stories: vec![],
                        story_registrations: None,
                        repository_loads: None,
                        diagnostics: vec![],
                    }),
                    call => panic!("unexpected request {call:?}"),
                })
            }),
    )));
    let mut runtime = Runtime::new(
        tree.clone(),
        tree,
        Arc::new(Unimock::new(())),
        pool,
        Arc::new(MemoryCache::new(0, 0)),
        Arc::new(Unimock::new(())),
        "test".into(),
        None,
    );
    runtime.styles = Arc::new(Mutex::new(StylesheetCache::new(0)));
    let config = ResolvedConfig {
        input: Config {
            renderer: Some("renderer.tsx".into()),
            ..Default::default()
        },
        file: "/repo/mokly.config.json".into(),
        repo_root: "/repo".into(),
        roots: vec![],
        modules: ResolvedModules {
            renderers: vec![Some("renderer.tsx".into())],
            ..Default::default()
        },
        authored_inputs: vec![],
    };
    let provider: &dyn DefinitionProvider = &runtime;
    let described = provider.describe(&config, &[]).unwrap();
    let context = &described.generation.as_ref().unwrap().css_context;
    let lease = runtime
        .prepared
        .lock()
        .unwrap()
        .get(context)
        .unwrap()
        .upgrade()
        .unwrap();
    let root = StylesheetRoot {
        path: "renderer.tsx".into(),
        stylesheets: vec!["main.css".into()],
        excluded: Default::default(),
        vite_folder: None,
        local_css: false,
        postcss: None,
    };
    let before = lease.compiler.bundle(&root).unwrap();
    changed.store(true, Ordering::SeqCst);
    let after = lease.compiler.bundle(&root).unwrap();
    assert_eq!(before.css, after.css);
    assert_eq!(reads.load(Ordering::SeqCst), 1);
}
