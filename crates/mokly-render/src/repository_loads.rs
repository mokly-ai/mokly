//! Repository files that Node loaded behind an installed module, as inputs of its record.

use std::collections::{BTreeMap, BTreeSet};
use std::iter;
use std::path::Path;

use mokly_catalogue::render_sources::JavaScriptFolderGraph;
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::error::{InternalError, Result};
use crate::sources::SideTree;

/// The digest of each repository file that Node found behind each installed module.
type Loads = BTreeMap<String, BTreeMap<String, String>>;
type Values = BTreeMap<String, BTreeSet<String>>;
type Digests = BTreeMap<String, Option<String>>;

/// Keep the files that the source tree of a side has, and the files of the working tree that a
/// base loads in place of a missing one, which the sidecar gives by their private names. A module
/// can write a file and then find it with `require.resolve`. Such a file is an output, and its
/// bytes can differ in each run.
pub(crate) fn authored(loads: &Loads, tree: &dyn SourceTree, root: &Path) -> Result<Loads> {
    let mut authored = Loads::new();
    for (installed, files) in loads {
        for (file, digest) in files {
            let node = match tree.project(&root.join(file)) {
                Ok(node) => node,
                Err(source) => return Err(InternalError::Source { source }.into()),
            };
            if node.is_some_and(|node| node.kind == FileKind::File) {
                let files = authored.entry(installed.clone()).or_default();
                files.insert(file.clone(), digest.clone());
            }
        }
    }
    Ok(authored)
}

/// Give each file of the working tree among the loads of a base to the evidence of its tree. An edit
/// during the build then stops the build, and a later one ends the use of a base that Serve keeps.
pub(crate) fn observe<'a>(
    loads: impl IntoIterator<Item = (&'a String, &'a String)>,
    tree: &SideTree,
) -> Result<()> {
    if tree._base.is_none() {
        return Ok(());
    }
    for (file, digest) in loads {
        let path = tree.root.join(file);
        if tree.linked(&path).is_none() {
            continue;
        }
        let baseline = ReadBaseline::Late(digest.clone());
        if let Err(source) = tree.observe_input(&path, &baseline) {
            return Err(InternalError::Source { source }.into());
        }
    }
    Ok(())
}

/// Add the files of each installed module to the values that it imports, in the whole graph
/// and in each folder graph that holds the module. A value is a key input and no graph edge,
/// so a stylesheet that Node reads or only resolves links to no document.
pub(crate) fn include(
    loads: &Loads,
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
pub(crate) mod repository_loads_tests;
