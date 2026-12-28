//! Confined directory inventories exclude pruned and symlinked descendants.

use std::collections::{BTreeMap, BTreeSet};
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

    /// Whether a directory of the request can have appeared before the registration of its
    /// parent. `registered` holds the directories that existed, and `added` the ones that the
    /// last batch registered.
    pub(crate) fn unsettled(
        &self,
        registered: &BTreeSet<PathBuf>,
        added: &BTreeSet<PathBuf>,
    ) -> bool {
        let deepest = registered.last();
        deepest.is_some_and(|path| *path != self.directory && added.contains(path))
    }
}

pub(crate) fn directories(tree: &dyn SourceTree, plan: &Plan) -> Result<BTreeSet<PathBuf>> {
    let mut result = BTreeSet::new();
    for path in &plan.roots {
        result.extend(parents(tree, path, &plan.repository));
    }
    let pending = plan.roots.iter().filter(|root| admitted(tree, plan, root));
    let pending = pending.cloned().collect();
    walk(tree, plan, pending, BTreeSet::new(), &mut result)?;
    Ok(result)
}

/// Whether the plan admits the directory that `root` reaches now. A link above the root can
/// appear after the check of the configuration.
fn admitted(tree: &dyn SourceTree, plan: &Plan, root: &Path) -> bool {
    !matches!(tree.project(root), Ok(Some(node)) if !plan.admits(root, &node.identity))
}

/// Add the directories that appeared below the `added` ones of an inventory, and each root that
/// appeared below one. The result says whether one did. The inventory also holds the ancestors
/// of the roots, and the walk does not enter their other children. A failed walk adds nothing.
pub(crate) fn extend(
    tree: &dyn SourceTree,
    plan: &Plan,
    added: &BTreeSet<PathBuf>,
    inventory: &mut BTreeSet<PathBuf>,
) -> Result<bool> {
    let below =
        |path: &Path, tops: &BTreeSet<PathBuf>| path.ancestors().any(|top| tops.contains(top));
    let known = added
        .intersection(inventory)
        .filter(|path| below(path, &plan.roots));
    let absent = plan
        .roots
        .difference(inventory)
        .filter(|root| below(root, added) && admitted(tree, plan, root));
    let pending: Vec<_> = known.chain(absent).cloned().collect();
    let mut visited = inventory.clone();
    for path in &pending {
        visited.remove(path);
    }
    let mut extended = inventory.clone();
    walk(tree, plan, pending, visited, &mut extended)?;
    let appeared = !extended.is_subset(inventory);
    *inventory = extended;
    Ok(appeared)
}

/// The `added` directories that a scan would not admit, because a path now leads through a
/// link. An admitted root and the directories below it keep a link above the root.
pub(crate) fn redirected(
    tree: &dyn SourceTree,
    plan: &Plan,
    added: &BTreeSet<PathBuf>,
) -> BTreeSet<PathBuf> {
    let mut moved = BTreeMap::new();
    for path in added {
        if let Ok(Some(node)) = tree.project(path)
            && node.identity != *path
        {
            moved.insert(path.clone(), node.identity);
        }
    }
    if moved.is_empty() {
        return BTreeSet::new();
    }
    let mut roots = Vec::new();
    for root in &plan.roots {
        if let Ok(Some(node)) = tree.project(root)
            && node.lexical_kind == FileKind::Directory
            && plan.admits(root, &node.identity)
        {
            roots.push((root, node.identity));
        }
    }
    moved.retain(|path, identity| {
        !roots.iter().any(|(root, real)| {
            path.strip_prefix(root)
                .is_ok_and(|suffix| *identity == real.join(suffix))
        })
    });
    moved.into_keys().collect()
}

/// Add the `pending` directories and the ones below them, without the `visited` ones.
fn walk(
    tree: &dyn SourceTree,
    plan: &Plan,
    mut pending: Vec<PathBuf>,
    mut visited: BTreeSet<PathBuf>,
    result: &mut BTreeSet<PathBuf>,
) -> Result<()> {
    while let Some(directory) = pending.pop() {
        if plan.pruned(&directory, true) || !visited.insert(directory.clone()) {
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
    Ok(())
}
