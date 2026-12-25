//! Logical dependency names preserve source precedence and installation lookup stamps.

use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_compare::ancestor_roots::dependency_directory;
use mokly_source_interface::error::Result;
use mokly_source_interface::tree::{Node, SourceTree};

/// Private compilation inputs address the installation, independent of source overlays.
pub(crate) const INSTALLED_INPUT_PREFIX: &str = "node_modules/.mokly-roots/installed/";

/// Private witness names keep repository aliases separate from selected package roots.
pub(crate) const SOURCE_INPUT_PREFIX: &str = "node_modules/.mokly-roots/source/";

/// Private witness names of repository files that a link of the installation reaches. The index
/// of the repository root and the path below it follow.
const LINKED_INPUT_PREFIX: &str = "node_modules/.mokly-roots/linked/";

/// The index of the dependency root that an installed name selects, and the path below it.
pub(crate) fn installed(path: &str) -> Option<(usize, &str)> {
    if path == "node_modules" {
        return Some((0, ""));
    }
    let rest = path.strip_prefix("node_modules/")?;
    let Some(rest) = rest.strip_prefix(".mokly-roots/") else {
        return Some((0, rest));
    };
    let (index, rest) = rest.split_once('/').unwrap_or((rest, ""));
    Some((index.parse().ok()?, rest))
}

/// Decode a private repository witness name before package-root selection.
pub(crate) fn repository_input(root: &Path, path: &Path) -> Option<PathBuf> {
    let relative = path
        .strip_prefix(root)
        .ok()?
        .to_string_lossy()
        .replace('\\', "/");
    relative
        .strip_prefix(SOURCE_INPUT_PREFIX)
        .map(|name| root.join(name))
}

/// The private name of a file below one of the repository roots.
pub(crate) fn linked_name(repository_roots: &[PathBuf], file: &Path) -> Option<String> {
    repository_roots
        .iter()
        .enumerate()
        .find_map(|(index, root)| {
            let name = file.strip_prefix(root).ok()?;
            let name = name.to_string_lossy().replace('\\', "/");
            Some(format!("{LINKED_INPUT_PREFIX}{index}/{name}"))
        })
}

/// Decode a name of [`linked_name`] to the file that the link reaches.
pub(crate) fn linked_input(
    repository_roots: &[PathBuf],
    root: &Path,
    path: &Path,
) -> Option<PathBuf> {
    let relative = path
        .strip_prefix(root)
        .ok()?
        .to_string_lossy()
        .replace('\\', "/");
    let (index, name) = relative
        .strip_prefix(LINKED_INPUT_PREFIX)?
        .split_once('/')?;
    let repository = repository_roots.get(index.parse::<usize>().ok()?)?;
    Some(repository.join(name))
}

/// Find an inventoried source for a logical dependency without changing its classification.
pub(crate) fn source_node(
    tree: &dyn SourceTree,
    root: &Path,
    aliases: &BTreeMap<String, String>,
    path: &str,
) -> Result<Option<(PathBuf, Node)>> {
    for candidate in source_candidates(aliases, path) {
        if let Some(node) = tree.project(&root.join(candidate))?
            && node.identity.starts_with(root)
        {
            return Ok(Some((node.identity.clone(), node)));
        }
    }
    Ok(None)
}

/// The logical name of a repository path in an authored dependency root, or none outside
/// these roots.
pub(crate) fn logical_source(aliases: &BTreeMap<String, String>, path: &str) -> Option<String> {
    aliases
        .iter()
        .filter(|(alias, _)| {
            path.strip_prefix(alias.as_str())
                .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
        })
        .max_by_key(|(alias, _)| alias.len())
        .map(|(alias, logical)| format!("{logical}{}", &path[alias.len()..]))
}

/// The repository paths that may hold a logical dependency name, longest first.
pub(crate) fn source_candidates(aliases: &BTreeMap<String, String>, path: &str) -> Vec<String> {
    if path.starts_with(INSTALLED_INPUT_PREFIX) || dependency_directory(path).is_none() {
        return Vec::new();
    }
    let prefix = aliases
        .values()
        .filter(|prefix| {
            path.strip_prefix(prefix.as_str())
                .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
        })
        .max_by_key(|prefix| prefix.len());
    let mut candidates = match prefix {
        Some(prefix) => aliases
            .iter()
            .filter(|(_, logical)| *logical == prefix)
            .map(|(source, _)| format!("{source}{}", &path[prefix.len()..]))
            .collect::<Vec<_>>(),
        None => vec![path.into()],
    };
    candidates.sort_by_key(|path| Reverse(path.len()));
    candidates
}
