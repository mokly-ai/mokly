//! The file names of one directory, as a stamp compares them.

use std::collections::BTreeSet;
use std::io;
use std::path::{Path, PathBuf};

use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{FileKind, SourceTree};

/// The names of the entries directly in a directory, without the folders and submodules.
/// This is the rule of `directoryFiles` in the sidecar, whose lists fill the stamp. An absent
/// directory has no names. A link or a file at `path` is a failed read.
pub(crate) fn membership(tree: &dyn SourceTree, path: &Path) -> Option<BTreeSet<PathBuf>> {
    let children = match tree.children(path) {
        Ok(children) => children,
        Err(SourceError::Io { source, .. }) if source.kind() == io::ErrorKind::NotFound => {
            return Some(BTreeSet::new());
        }
        Err(_) => return None,
    };
    Some(
        children
            .into_iter()
            .filter(|child| !matches!(child.kind, FileKind::Directory | FileKind::Submodule))
            .map(|child| PathBuf::from(child.name))
            .collect(),
    )
}

#[cfg(test)]
#[path = "_tests_/stamp_membership_tests.rs"]
mod stamp_membership_tests;
