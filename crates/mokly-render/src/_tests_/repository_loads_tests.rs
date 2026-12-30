//! A repository file behind an installed module enters the record of that module in each graph.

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
fn a_loaded_file_joins_the_values_of_its_installed_module_and_keeps_a_compiled_record() {
    let loads = BTreeMap::from([(
        INSTALLED.into(),
        BTreeMap::from([(LOADED.into(), "loaded".into())]),
    )]);
    let mut values = BTreeMap::from([(INSTALLED.into(), BTreeSet::from(["a.css".into()]))]);
    let mut digests = BTreeMap::from([(LOADED.into(), Some("compiled".into()))]);
    let mut folders = [
        graph("web", &[(INSTALLED, &[])]),
        graph("site", &[("site/page.js", &[])]),
    ];

    include(&loads, &mut values, &mut digests, &mut folders);

    assert_eq!(
        values[INSTALLED],
        BTreeSet::from(["a.css".into(), LOADED.into()])
    );
    assert_eq!(digests[LOADED].as_deref(), Some("compiled"));
    let [web, site] = &folders;
    assert!(web.modules[INSTALLED].is_empty());
    assert_eq!(
        web.value_imports[INSTALLED],
        BTreeSet::from([LOADED.into()])
    );
    assert_eq!(web.module_digests[LOADED].as_deref(), Some("loaded"));
    assert!(site.value_imports.is_empty() && site.module_digests.is_empty());
}
