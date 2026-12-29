//! The spelling of a path that its folders store.

use std::fs;
use std::path::Path;

use crate::composed_names::compose;
use crate::identity::RepoPath;

/// Replace each part of an existing path with the name that its folder stores.
/// A part keeps its spelling when its folder cannot be listed.
pub(crate) fn read(root: &Path, path: &RepoPath) -> String {
    let mut stored = String::with_capacity(path.as_str().len());
    for part in path.as_str().split('/') {
        let names = fs::read_dir(root.join(&stored))
            .into_iter()
            .flatten()
            .filter_map(|entry| entry.ok()?.file_name().into_string().ok());
        let name = select(part, names);
        if !stored.is_empty() {
            stored.push('/');
        }
        stored.push_str(name.as_deref().unwrap_or(part));
    }
    stored
}

/// The entry that the host opens for `part`: the same name, or else the only
/// name that differs in case or composition. Two such names, or none, give none.
fn select(part: &str, names: impl Iterator<Item = String>) -> Option<String> {
    let folded = fold(part);
    let mut similar = None;
    let mut count = 0;
    for name in names {
        if name == part {
            return Some(name);
        }
        if fold(&name) == folded {
            similar = Some(name);
            count += 1;
        }
    }
    similar.filter(|_| count == 1)
}

fn fold(name: &str) -> String {
    compose(name)
        .as_deref()
        .unwrap_or(name)
        .chars()
        .flat_map(char::to_uppercase)
        .flat_map(char::to_lowercase)
        .collect()
}

#[cfg(test)]
#[path = "_tests_/stored_names_tests.rs"]
mod stored_names_tests;
