//! Confined directory inventories exclude denied and symlinked descendants.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::error::{InternalError, Result};
use crate::plan::Plan;

pub(crate) fn parents(tree: &dyn SourceTree, path: &Path, repository: &Path) -> BTreeSet<PathBuf> {
    path.parent()
        .map_or_else(BTreeSet::new, |parent| confined(tree, parent, repository))
}

/// `directory` and its ancestors that are real directories inside `bound`.
fn confined(tree: &dyn SourceTree, directory: &Path, bound: &Path) -> BTreeSet<PathBuf> {
    directory.ancestors().filter(|path| path.starts_with(bound))
        .filter(|path| matches!(tree.project(path), Ok(Some(node)) if node.kind == FileKind::Directory && node.identity == *path))
        .map(Path::to_owned).collect()
}

/// What the plan asks the observer to register for one target.
#[derive(PartialEq, Eq)]
pub(crate) struct Request {
    directory: PathBuf,
    dependency_root: Option<PathBuf>,
}

impl Request {
    /// A membership directory reports its own files, and every other target needs its parent.
    pub(crate) fn of(path: &Path, plan: &Plan) -> Self {
        let directory = if plan.resolution_directories.contains_key(path) {
            path
        } else {
            path.parent().unwrap_or(path)
        };
        Self {
            directory: directory.into(),
            dependency_root: plan.dependency_roots.get(path).cloned(),
        }
    }

    pub(crate) fn directories(&self, tree: &dyn SourceTree, plan: &Plan) -> BTreeSet<PathBuf> {
        let mut result = confined(tree, &self.directory, &plan.repository);
        if let Some(root) = &self.dependency_root {
            result.extend(confined(tree, &self.directory, root));
        }
        result
    }
}

pub(crate) fn directories(tree: &dyn SourceTree, plan: &Plan) -> Result<BTreeSet<PathBuf>> {
    let mut plan = plan.clone();
    plan.exact.clear();
    plan.ancestors.clear();
    let mut result = BTreeSet::new();
    let mut visited = BTreeSet::new();
    let mut pending: Vec<_> = plan.roots.iter().cloned().collect();
    for path in &plan.roots {
        result.extend(parents(tree, path, &plan.repository));
    }
    while let Some(directory) = pending.pop() {
        if plan.denied(&directory, true) || !visited.insert(directory.clone()) {
            continue;
        }
        result.insert(directory.clone());
        let children = match tree.children(&directory) {
            Ok(children) => children,
            Err(source) if source.is_vanished() => {
                result.remove(&directory);
                continue;
            }
            Err(source) => return Err(InternalError::Source { source }.into()),
        };
        for child in children {
            if child.kind == FileKind::Directory {
                pending.push(directory.join(child.name));
            }
        }
    }
    Ok(result)
}
