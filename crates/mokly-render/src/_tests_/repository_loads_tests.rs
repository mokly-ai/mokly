//! A repository file behind an installed module enters each graph that holds the module.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::render_sources::JavaScriptFolderGraph;

use super::include;

const INSTALLED: &str = "node_modules/kit/index.js";
const LOADED: &str = "packages/ws/index.js";

fn graph(folder: &str, modules: &[(&str, &[&str])]) -> JavaScriptFolderGraph {
    JavaScriptFolderGraph {
        folder: folder.into(),
        roots: BTreeSet::new(),
        renderers: BTreeMap::new(),
        root_modules: BTreeMap::new(),
        modules: modules
            .iter()
            .map(|(path, imports)| {
                let imports = imports.iter().map(|path| (*path).into()).collect();
                ((*path).into(), imports)
            })
            .collect(),
        value_imports: BTreeMap::new(),
        module_digests: BTreeMap::new(),
        resolution_digests: BTreeMap::new(),
        class_map_digests: BTreeMap::new(),
        preview_stylesheet_digests: BTreeMap::new(),
        setup_digest: String::new(),
    }
}

#[test]
fn a_loaded_file_joins_the_graphs_of_its_installed_module_and_keeps_a_compiled_record() {
    let loads = BTreeMap::from([(
        INSTALLED.into(),
        BTreeMap::from([(LOADED.into(), "loaded".into())]),
    )]);
    let mut whole = graph("", &[(INSTALLED, &[]), (LOADED, &["packages/ws/inner.js"])]);
    whole
        .module_digests
        .insert(LOADED.into(), Some("compiled".into()));
    let mut folders = [
        graph("web", &[(INSTALLED, &[])]),
        graph("site", &[("site/page.js", &[])]),
    ];

    include(
        &loads,
        &mut whole.modules,
        &mut whole.module_digests,
        &mut folders,
    );

    assert_eq!(whole.modules[INSTALLED], [LOADED]);
    assert_eq!(whole.modules[LOADED], ["packages/ws/inner.js"]);
    assert_eq!(whole.module_digests[LOADED].as_deref(), Some("compiled"));
    assert_eq!(folders[0].modules[INSTALLED], [LOADED]);
    assert_eq!(folders[0].module_digests[LOADED].as_deref(), Some("loaded"));
    assert_eq!(
        folders[1].modules.keys().collect::<Vec<_>>(),
        ["site/page.js"]
    );
    assert!(folders[1].module_digests.is_empty());
}
