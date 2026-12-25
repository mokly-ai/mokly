//! The direct file names of a directory, as module lookups record them.

use std::collections::BTreeSet;
use std::io;
use std::path::Path;

use crate::error::{Result, SourceError};
use crate::tree::{FileKind, SourceTree};

/// The names directly in `path`, without the folders and submodules. This is the rule of
/// `directoryFiles` in the sidecar, so a path that holds no directory has no names, also when a
/// regular file or a dangling link is there. A link to a directory is a failed read.
pub fn files(tree: &dyn SourceTree, path: &Path) -> Result<BTreeSet<String>> {
    let children = match tree.children(path) {
        Err(error) if !holds_directory(tree, path, &error)? => return Ok(BTreeSet::new()),
        children => children?,
    };
    Ok(children
        .into_iter()
        .filter(|child| !matches!(child.kind, FileKind::Directory | FileKind::Submodule))
        .map(|child| child.name)
        .collect())
}

/// Whether a directory can be at `path` after a listing failed with `error`.
fn holds_directory(tree: &dyn SourceTree, path: &Path, error: &SourceError) -> Result<bool> {
    match error {
        SourceError::Io { source, .. } if source.kind() == io::ErrorKind::NotFound => Ok(false),
        SourceError::Io { source, .. } if source.kind() == io::ErrorKind::NotADirectory => Ok(tree
            .project(path)?
            .is_some_and(|node| node.kind == FileKind::Directory)),
        _ => Ok(true),
    }
}
