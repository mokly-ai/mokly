//! The names that the folders of a checkout store.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use crate::composed_names::compose;
use crate::disk::Disk;
use crate::error::Result;
use crate::identity::RepoPath;

/// The folders of one status check. It lists each folder at most once.
pub(crate) struct Folders<'a> {
    disk: &'a dyn Disk,
    root: &'a Path,
    names: BTreeMap<String, BTreeSet<String>>,
}

impl<'a> Folders<'a> {
    pub(crate) fn new(disk: &'a dyn Disk, root: &'a Path) -> Self {
        Self {
            disk,
            root,
            names: BTreeMap::new(),
        }
    }

    /// Replace each part of an existing path with the name that its folder
    /// stores. A part keeps its spelling when no single name matches.
    pub(crate) fn stored(&mut self, path: &RepoPath) -> Result<RepoPath> {
        let mut stored = String::with_capacity(path.as_str().len());
        for part in path.as_str().split('/') {
            let name = select(part, self.names(&stored)).unwrap_or(part).to_owned();
            if !stored.is_empty() {
                stored.push('/');
            }
            stored.push_str(&name);
        }
        RepoPath::parse(&stored)
    }

    /// Whether a folder on `path` stores another entry that Git also calls
    /// `composed`, so that the composed name does not tell the two apart.
    pub(crate) fn separate(&mut self, path: &RepoPath, composed: &str) -> bool {
        self.any_folder(path.as_str(), composed, |names, part, other| {
            let same = |name: &String| name != part && compose_name(name) == other;
            names.contains(part) && names.iter().any(same)
        })
    }

    /// Whether `path` and `other` name one entry, because no folder on `path`
    /// stores both names. A folder that gives no names does not tell this.
    pub(crate) fn one_entry(&mut self, path: &str, other: &str) -> bool {
        !self.any_folder(path, other, |names, part, other| {
            names.is_empty() || (names.contains(part) && names.contains(other))
        })
    }

    /// Whether `test` holds for the names in a folder of `path` and for the
    /// two different names that `path` and `other` have there.
    fn any_folder(
        &mut self,
        path: &str,
        other: &str,
        test: impl Fn(&BTreeSet<String>, &str, &str) -> bool,
    ) -> bool {
        let mut folder = "";
        let mut end = 0;
        for (part, other) in path.split('/').zip(other.split('/')) {
            if part != other && test(self.names(folder), part, other) {
                return true;
            }
            end += part.len();
            folder = &path[..end];
            end += 1;
        }
        false
    }

    fn names(&mut self, folder: &str) -> &BTreeSet<String> {
        self.names
            .entry(folder.to_owned())
            .or_insert_with(|| self.disk.names(&self.root.join(folder)))
    }
}

/// The entry that the host opens for `part`: the same name, or else the only
/// name that differs in case, or else the only one that also differs in
/// composition. NTFS ignores case and keeps two compositions apart, and it
/// keeps `ß` and `ss` apart too, so the case rule maps one letter to one.
fn select<'a>(part: &str, names: &'a BTreeSet<String>) -> Option<&'a str> {
    let same = names.get(part).map(String::as_str);
    same.or_else(|| only(part, names, ignore_case))
        .or_else(|| only(part, names, |name| fold(&compose_name(name))))
}

fn only<'a>(
    part: &str,
    names: &'a BTreeSet<String>,
    key: impl Fn(&str) -> String,
) -> Option<&'a str> {
    let wanted = key(part);
    let mut similar = names.iter().filter(|name| key(name) == wanted);
    let first = similar.next()?;
    similar.next().is_none().then_some(first.as_str())
}

fn compose_name(name: &str) -> String {
    compose(name).unwrap_or_else(|| name.to_owned())
}

/// The name for a comparison without case, which maps one letter to one.
pub(crate) fn ignore_case(name: &str) -> String {
    let upper = |letter: char| {
        let mut letters = letter.to_uppercase();
        letters.next().filter(|_| letters.next().is_none())
    };
    name.chars()
        .map(|letter| upper(letter).unwrap_or(letter))
        .collect()
}

fn fold(name: &str) -> String {
    name.chars()
        .flat_map(char::to_uppercase)
        .flat_map(char::to_lowercase)
        .collect()
}

#[cfg(test)]
#[path = "_tests_/stored_names_tests.rs"]
mod stored_names_tests;
