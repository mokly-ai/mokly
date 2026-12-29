//! Repository files that Node loaded behind an installed module, as modules of the graph.

use std::collections::BTreeMap;

use mokly_catalogue::render_sources::JavaScriptFolderGraph;

type Modules = BTreeMap<String, Vec<String>>;
type Digests = BTreeMap<String, Option<String>>;

/// Add the files of each installed module as its imports, in the whole graph and in each
/// folder graph that holds the module.
pub(crate) fn include(
    loads: &BTreeMap<String, BTreeMap<String, String>>,
    modules: &mut Modules,
    digests: &mut Digests,
    folder_graphs: &mut [JavaScriptFolderGraph],
) {
    let folders = folder_graphs
        .iter_mut()
        .map(|graph| (&mut graph.modules, &mut graph.module_digests));
    for (modules, digests) in std::iter::once((modules, digests)).chain(folders) {
        for (installed, files) in loads {
            let Some(imports) = modules.get_mut(installed) else {
                continue;
            };
            imports.extend(files.keys().cloned());
            for (file, digest) in files {
                // The compiler already recorded a file that it also transformed.
                modules.entry(file.clone()).or_default();
                digests
                    .entry(file.clone())
                    .or_insert_with(|| Some(digest.clone()));
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/repository_loads_tests.rs"]
mod repository_loads_tests;
