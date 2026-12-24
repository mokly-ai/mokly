//! A renderer closure read keeps the cold class-map batch of a head attempt parallel.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::thread;

use mokly_css::error::{CssError, InternalError};
use mokly_css::types::StylesheetRoot;
use mokly_graph::delivery_inputs::RendererCopy;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{SourceTree, SourceTreeMock};
use mokly_test_support::capture::Trace;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_style_roots::{ModuleRoots, prepare_roots};
use crate::dependency_usage::{DependencyUsage, UsedDependencies};
use crate::error::{RenderError, Result};
use crate::graph_names::GraphNames;
use crate::postcss_owners::PostcssOwners;
use crate::renderer_copies::RendererRoots;
use crate::stylesheet_class_maps::ClassMapCompiler;
use crate::stylesheet_store::StylesheetCache;

use super::support::{Script, attempt, compiled, config, inner, maps, watch};

/// A renderer that imports `theme.css`, whose bundle also reads `tokens.css`, and three entries.
fn modules() -> BTreeMap<String, Vec<String>> {
    [
        ("render.tsx", &["theme.css"][..]),
        ("theme.css", &[]),
        ("tokens.css", &[]),
        ("e0.tsx", &["e0.css"]),
        ("e0.css", &[]),
        ("e1.tsx", &["tokens.css", "e1.css"]),
        ("e1.css", &[]),
        ("e2.tsx", &["e2.css"]),
        ("e2.css", &[]),
    ]
    .into_iter()
    .map(|(path, imports)| {
        let imports = imports.iter().map(|import| (*import).to_owned()).collect();
        (path.to_owned(), imports)
    })
    .collect()
}

/// Observations and stamps of the records that the batch commits.
fn tree() -> Arc<dyn SourceTree> {
    Arc::new(Unimock::new((
        SourceTreeMock::physical
            .each_call(matching!(_))
            .answers(&|_, path| Ok(Some(path.into())))
            .at_least_times(0),
        SourceTreeMock::observe_inputs
            .each_call(matching!(_, _))
            .answers(&|_, _, _| Ok(()))
            .at_least_times(0),
        SourceTreeMock::digest
            .each_call(matching!(_))
            .answers(&|_, _| Ok("hash".into()))
            .at_least_times(0),
    )))
}

fn prepare(compiler: &dyn ClassMapCompiler) -> Result<Vec<StylesheetRoot>> {
    prepare_modules(compiler, &modules())
}

fn prepare_modules(
    compiler: &dyn ClassMapCompiler,
    modules: &BTreeMap<String, Vec<String>>,
) -> Result<Vec<StylesheetRoot>> {
    let entries = ["e0.tsx", "e1.tsx", "e2.tsx"].map(String::from);
    // One part names the renderer, and its entries drop the renderer's closure.
    let renderers = RendererRoots {
        modules: BTreeSet::from(["render.tsx".into()]),
        copies: BTreeSet::from([RendererCopy {
            module: "render.tsx".into(),
            folder: None,
        }]),
        files: entries
            .iter()
            .map(|entry| (entry.clone(), "render.tsx".into()))
            .collect(),
        previews: BTreeMap::new(),
    };
    let names = GraphNames {
        previews: &BTreeMap::new(),
        roots: &BTreeMap::new(),
        graphs: &[],
    };
    prepare_roots(
        compiler,
        ModuleRoots {
            graphs: names.graphs,
            modules,
            renderers: &renderers,
            postcss: &PostcssOwners::new(&config(), &[], names),
            entries: &entries,
            previews: &BTreeMap::new(),
            loaders: &BTreeMap::new(),
            vite: false,
        },
    )
}

#[test]
fn a_renderer_closure_keeps_the_cold_head_batch_parallel() {
    let caller = thread::current().id();
    let compiles = Arc::new(Mutex::new(Vec::new()));
    let recorded = compiles.clone();
    let script: Arc<Script> = Arc::new(move |root, _| {
        recorded
            .lock()
            .unwrap()
            .push((root.path.clone(), thread::current().id() == caller));
        let mut compilation = compiled(root);
        if root.path == "render.tsx" {
            compilation.bundle.inputs = BTreeMap::from([
                ("theme.css".into(), b"@import './tokens.css';".to_vec()),
                ("tokens.css".into(), b"a{}".to_vec()),
            ]);
            compilation.bundle.delivered = compilation.bundle.inputs.keys().cloned().collect();
        }
        Ok(compilation)
    });
    let events = Arc::new(Mutex::new(Vec::new()));
    let shared = Arc::new(Mutex::new(StylesheetCache::default()));
    let usage = Arc::new(UsedDependencies::default());
    let compiler = attempt(inner(script, usage, watch(events), true), tree(), &shared);
    let roots = prepare(&compiler).unwrap();
    assert_eq!(
        roots
            .iter()
            .map(|root| {
                let excluded: Vec<_> = root.excluded.files.iter().map(String::as_str).collect();
                (root.path.as_str(), root.stylesheets.clone(), excluded)
            })
            .collect::<Vec<_>>(),
        [
            ("render.tsx", vec!["theme.css".to_owned()], vec![]),
            (
                "e0.tsx",
                vec!["e0.css".into()],
                vec!["theme.css", "tokens.css"]
            ),
            (
                "e1.tsx",
                vec!["e1.css".into()],
                vec!["theme.css", "tokens.css"]
            ),
            (
                "e2.tsx",
                vec!["e2.css".into()],
                vec!["theme.css", "tokens.css"]
            ),
        ]
    );
    assert_eq!(compiler.class_maps(&roots, 4).unwrap(), maps("e2.tsx"));
    let compiles = compiles.lock().unwrap().clone();
    assert_eq!(
        compiles.first(),
        Some(&("render.tsx".to_owned(), true)),
        "the closure read compiles the renderer on the caller"
    );
    let mut batch = compiles[1..].to_vec();
    batch.sort();
    assert_eq!(
        batch,
        [
            ("e0.tsx".to_owned(), false),
            ("e1.tsx".into(), false),
            ("e2.tsx".into(), false),
            ("render.tsx".into(), false),
        ],
        "the cold batch compiles every root on its workers"
    );
    assert_eq!(
        compiler.closure_compilations.lock().unwrap().len(),
        0,
        "the parallel batch releases the kept renderer compilation"
    );
}

#[test]
fn serial_class_maps_reuse_the_renderer_closure() {
    let mut shared_modules = modules();
    for entry in ["e0.tsx", "e1.tsx", "e2.tsx"] {
        shared_modules.insert(entry.into(), vec!["tokens.css".into()]);
    }
    let cases = [
        ("one worker", modules(), 1, false),
        ("renderer only", shared_modules, 4, false),
        ("duplicate keys", modules(), 4, true),
    ];
    let results = cases.map(|(case, modules, workers, duplicate)| {
        let compiles = Arc::new(Mutex::new(Vec::new()));
        let recorded = compiles.clone();
        let script: Arc<Script> = Arc::new(move |root, _| {
            recorded.lock().unwrap().push(root.path.clone());
            let mut compilation = compiled(root);
            if root.path == "render.tsx" {
                compilation.bundle.inputs = BTreeMap::from([
                    ("theme.css".into(), b"@import './tokens.css';".to_vec()),
                    ("tokens.css".into(), b"a{}".to_vec()),
                ]);
                compilation.bundle.delivered = compilation.bundle.inputs.keys().cloned().collect();
                compilation.bundle.css_modules = maps("e2.tsx");
            }
            Ok(compilation)
        });
        let shared = Arc::new(Mutex::new(StylesheetCache::default()));
        let usage = Arc::new(UsedDependencies::default());
        let events = Arc::new(Mutex::new(Vec::new()));
        let compiler = attempt(inner(script, usage, watch(events), true), tree(), &shared);
        let trace = Trace::default();
        let class_maps = trace.in_scope(|| {
            let mut roots = prepare_modules(&compiler, &modules).unwrap();
            if duplicate {
                roots.insert(1, roots[0].clone());
            }
            compiler.class_maps(&roots, workers).unwrap()
        });
        assert_eq!(class_maps, maps("e2.tsx"), "{case}");
        let compiles = compiles.lock().unwrap();
        let renderer_compiles = compiles.iter().filter(|path| *path == "render.tsx").count();
        let bundles = trace.closed("css.bundle").len();
        (case, renderer_compiles, compiles.len(), bundles)
    });
    assert_eq!(
        results,
        [
            ("one worker", 1, 4, 4),
            ("renderer only", 1, 1, 1),
            ("duplicate keys", 1, 4, 4),
        ],
        "case, renderer compiles, total compiles, css.bundle spans"
    );
}

#[test]
fn a_failed_renderer_closure_keeps_its_dependency_usage() {
    let script: Arc<Script> = Arc::new(|root, usage| {
        usage.unmapped(&format!("/outside/{}/node_modules", root.path));
        Err(CssError::Internal(InternalError::Provider {
            source: Box::new(SourceError::Cancelled {
                path: "/repo/theme.css".into(),
            }),
        }))
    });
    let events = Arc::new(Mutex::new(Vec::new()));
    let shared = Arc::new(Mutex::new(StylesheetCache::default()));
    let usage = Arc::new(UsedDependencies::default());
    // A failed compile commits nothing, so the tree sees no call.
    let compiler = attempt(
        inner(script, usage.clone(), watch(events), true),
        Arc::new(Unimock::new(())),
        &shared,
    );
    let error = prepare(&compiler).unwrap_err();
    let RenderError::Css {
        source: CssError::Internal(InternalError::Provider { source }),
    } = error
    else {
        panic!("expected a CSS provider error, got {error:?}");
    };
    assert!(
        matches!(source.downcast_ref::<SourceError>(), Some(SourceError::Cancelled { path }) if path == Path::new("/repo/theme.css")),
        "expected cancellation for /repo/theme.css, got {source:?}"
    );
    assert_eq!(
        usage.unmapped_directories(),
        ["/outside/render.tsx/node_modules"]
    );
}
