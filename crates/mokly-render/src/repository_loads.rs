//! Repository files that Node loaded behind an installed module, as inputs of its record.

use std::collections::{BTreeMap, BTreeSet};
use std::iter;

use mokly_catalogue::render_sources::JavaScriptFolderGraph;

type Values = BTreeMap<String, BTreeSet<String>>;
type Digests = BTreeMap<String, Option<String>>;

/// Add the files of each installed module to the values that it imports, in the whole graph
/// and in each folder graph that holds the module. A value is a key input and no graph edge,
/// so a stylesheet that Node reads or only resolves links to no document.
pub(crate) fn include(
    loads: &BTreeMap<String, BTreeMap<String, String>>,
    values: &mut Values,
    digests: &mut Digests,
    folder_graphs: &mut [JavaScriptFolderGraph],
) {
    for (installed, files) in loads {
        let folders = folder_graphs
            .iter_mut()
            .filter(|graph| graph.modules.contains_key(installed))
            .map(|graph| (&mut graph.value_imports, &mut graph.module_digests));
        for (values, digests) in iter::once((&mut *values, &mut *digests)).chain(folders) {
            let imported = values.entry(installed.clone()).or_default();
            for (file, digest) in files {
                imported.insert(file.clone());
                // The compiler already recorded a file that it also transformed.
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
