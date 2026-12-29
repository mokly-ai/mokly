//! Recover authored dependency directories and files from completed bundle inputs.

use std::collections::{BTreeMap, BTreeSet};

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_css::types::Bundle;

/// The repository paths of each listed input, by its logical name.
type Files = BTreeMap<String, BTreeSet<String>>;

/// Record the dependency directories that a stylesheet bundle reached, and the repository paths
/// of its inputs from linked workspace packages.
pub(crate) fn stylesheet(
    catalogue: &mut PreparedCatalogue,
    bundle: &Bundle,
    assets: &[String],
    aliases: &BTreeMap<String, String>,
) {
    let (linked, installed): (Vec<_>, Vec<_>) = bundle
        .inputs
        .keys()
        .chain(assets)
        .partition(|path| bundle.repository_aliases.contains(*path));
    for path in linked {
        link(&mut catalogue.inventory.dependency_files, path, aliases);
    }
    let digests = bundle.dependency_digests.keys();
    let digests = digests.filter(|path| !bundle.repository_aliases.contains(*path));
    catalogue.dependency_directories.extend(
        installed
            .into_iter()
            .chain(digests)
            .filter_map(|path| directory(path, aliases)),
    );
}

/// Record the repository path of an input from a linked workspace package.
pub(crate) fn link(files: &mut Files, path: &str, aliases: &BTreeMap<String, String>) {
    if let Some(file) = file(path, aliases).filter(|file| file != path) {
        files.entry(path.into()).or_default().insert(file);
    }
}

/// Keep each name that also is the repository path of another input.
pub(crate) fn keep<'n>(files: &mut Files, names: impl IntoIterator<Item = &'n String>) {
    for name in names {
        if let Some(files) = files.get_mut(name) {
            files.insert(name.clone());
        }
    }
}

/// The authored dependency directory of a bundle input.
pub(crate) fn directory(path: &str, aliases: &BTreeMap<String, String>) -> Option<String> {
    place(path, aliases).map(|(directory, _)| directory)
}

/// The repository path of a bundle input. A logical name selects a dependency root, so the file
/// is below the authored directory of that root.
fn file(path: &str, aliases: &BTreeMap<String, String>) -> Option<String> {
    place(path, aliases).map(|(directory, below)| format!("{directory}{below}"))
}

/// The authored dependency directory of a bundle input, and the rest of the path.
fn place<'p>(path: &'p str, aliases: &BTreeMap<String, String>) -> Option<(String, &'p str)> {
    let prefix = if let Some(rest) = path.strip_prefix("node_modules/.mokly-roots/") {
        let (index, _) = rest.split_once('/')?;
        format!("node_modules/.mokly-roots/{index}")
    } else if path.starts_with("node_modules/") {
        "node_modules".into()
    } else {
        let parts: Vec<_> = path.split('/').collect();
        if parts
            .iter()
            .any(|part| matches!(*part, "" | "." | "..") || part.contains('\\'))
        {
            return None;
        }
        let index = parts.iter().position(|part| *part == "node_modules")?;
        let directory = parts[..=index].join("/");
        let below = &path[directory.len()..];
        return Some((directory, below));
    };
    aliases
        .iter()
        .filter(|(_, logical)| **logical == prefix)
        .max_by_key(|(authored, _)| authored.len())
        .map(|(authored, _)| (authored.clone(), &path[prefix.len()..]))
}

#[cfg(test)]
#[path = "_tests_/dependency_inputs_tests.rs"]
mod dependency_inputs_tests;
