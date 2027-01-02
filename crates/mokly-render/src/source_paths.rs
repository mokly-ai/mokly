//! Logical dependency names preserve source precedence and installation lookup stamps.

use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use mokly_compare::ancestor_roots::dependency_directory;
use mokly_source_interface::error::Result;
use mokly_source_interface::tree::{Node, SourceTree};

/// Private compilation inputs address the installation, independent of source overlays.
pub(crate) const INSTALLED_INPUT_PREFIX: &str = "node_modules/.mokly-roots/installed/";

/// Private witness names keep repository aliases separate from selected package roots.
pub(crate) const SOURCE_INPUT_PREFIX: &str = "node_modules/.mokly-roots/source/";

/// Private witness names of the paths at which the base read repository files of the
/// installation. The index of the repository root and the path below it follow.
const LINKED_INPUT_PREFIX: &str = "node_modules/.mokly-roots/linked";

/// The name of a read file in a render key, which is equal on both sides that share an
/// installation, or none for a file that no key holds.
pub(crate) fn keyed_name(name: &str) -> Option<&str> {
    (!folder_bound(name)).then(|| name.strip_prefix(INSTALLED_INPUT_PREFIX).unwrap_or(name))
}

/// Whether the bytes of an installation file depend on the folder of the checkout. The setup digest
/// of a Vite compile then holds what the file says, and no key holds its bytes. The sidecar lists
/// the state files in `install-state-files.ts`.
fn folder_bound(name: &str) -> bool {
    let npm = name.strip_suffix("/.package-lock.json");
    let berry = name.strip_suffix(".yarn/install-state.gz");
    npm.is_some_and(|root| root.split('/').any(|folder| folder == "node_modules"))
        || berry.is_some_and(|parent| parent.is_empty() || parent.ends_with('/'))
}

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

/// The private name of a path below one of the repository roots. It keeps each native name.
pub(crate) fn linked_name(repository_roots: &[PathBuf], path: &Path) -> Option<String> {
    let (index, name) = repository_roots
        .iter()
        .enumerate()
        .find_map(|(index, root)| Some((index, path.strip_prefix(root).ok()?)))?;
    let names = name.iter().map(OsStr::to_string_lossy);
    Some(
        names.fold(format!("{LINKED_INPUT_PREFIX}/{index}"), |path, name| {
            format!("{path}/{name}")
        }),
    )
}

/// Whether a name is one of [`linked_name`].
pub(crate) fn is_linked(name: &str) -> bool {
    name.starts_with(LINKED_INPUT_PREFIX)
}

/// Decode a name of [`linked_name`] to the path of the read.
pub(crate) fn linked_input(
    repository_roots: &[PathBuf],
    root: &Path,
    path: &Path,
) -> Option<PathBuf> {
    let mut rest = path
        .strip_prefix(root.join(LINKED_INPUT_PREFIX))
        .ok()?
        .components();
    let index = rest.next()?.as_os_str().to_str()?.parse::<usize>().ok()?;
    Some(repository_roots.get(index)?.join(rest.as_path()))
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
