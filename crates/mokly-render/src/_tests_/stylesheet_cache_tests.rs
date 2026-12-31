//! Oversized stylesheet results remain usable without retention in either cache.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use mokly_css::types::{Bundle, StylesheetBundler, StylesheetRoot};
use unimock::{MockFn, Unimock, matching};

use crate::stylesheet_cache::CachedStylesheets;
use crate::stylesheet_compiler::{Compilation, CompileRoot};
use crate::stylesheet_store::StylesheetCache;

#[test]
fn oversized_results_are_returned_but_recomputed_on_the_next_request() {
    let bundle = Bundle {
        read_evidence: Default::default(),
        route: "styles/main.css".into(),
        css: "a {color:red}".into(),
        assets: BTreeMap::new(),
        resolution_files: Default::default(),
        resolution_directories: Default::default(),
        resolution_roots: Default::default(),
        css_module_named_exports: Default::default(),
        css_modules: BTreeMap::new(),
        inputs: BTreeMap::new(),
        imported_by: BTreeMap::new(),
        repository_aliases: BTreeSet::new(),
        import_links: Default::default(),
        delivered: Default::default(),
        dependency_digests: BTreeMap::new(),
        plugin_inputs: BTreeMap::new(),
        directories: Vec::new(),
    };
    let compiler: &dyn StylesheetBundler = &CachedStylesheets::new(
        Arc::new(Unimock::new(
            CompileRoot
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    Ok(Compilation {
                        bundle: bundle.clone(),
                        capture: Default::default(),
                    })
                }))
                .n_times(2),
        )),
        Arc::new(Unimock::new(())),
        "/repo".into(),
        "test".into(),
        Arc::new(Mutex::new(StylesheetCache::new(1))),
    );
    let root = StylesheetRoot {
        path: "main.css".into(),
        stylesheets: vec!["main.css".into()],
        excluded: Default::default(),
        vite_folder: None,
        local_css: true,
        postcss: None,
    };
    assert_eq!(compiler.bundle(&root).unwrap().css, "a {color:red}");
    assert_eq!(compiler.bundle(&root).unwrap().css, "a {color:red}");
}
