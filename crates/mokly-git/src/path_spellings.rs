//! The spellings of a loaded path that can name it in a Git record.

use std::collections::BTreeMap;

use crate::composed_names::compose;
use crate::disk::WorkingPath;
use crate::error::Result;
use crate::identity::RepoPath;
use crate::repository::GitRepository;

/// One loaded path, in the spelling of the load and in the spelling of Git.
pub(crate) struct PathSpellings {
    /// The one name of the whole path, for each spelling that loads the file.
    pub(crate) name: RepoPath,
    /// The loaded spelling first, and then each different spelling of Git.
    pub(crate) names: Vec<RepoPath>,
    /// The path that Git lists for its status.
    pub(crate) query: RepoPath,
    /// The first directory that has a `.git` entry for Git to check.
    pub(crate) checkout_candidate: Option<RepoPath>,
}

impl PathSpellings {
    /// The first result that a lookup gives for one of the spellings.
    pub(crate) fn find<T>(&self, lookup: impl FnMut(&RepoPath) -> Option<T>) -> Option<T> {
        self.names.iter().find_map(lookup)
    }
}

impl GitRepository {
    /// Mokly loads a file by its stored name, but a load through a symbolic
    /// link can keep the written name of the link. So only a path that ends at
    /// a link needs its stored name. Git composes its arguments itself, so the
    /// query keeps each decomposed name.
    pub(crate) fn path_spellings(&self, paths: &[RepoPath]) -> Result<Vec<PathSpellings>> {
        let mut spellings = Vec::with_capacity(paths.len());
        let mut links = BTreeMap::new();
        for path in paths {
            self.runner.checkpoint()?;
            let WorkingPath {
                entry,
                link,
                checkout_candidate,
            } = self.disk.working_path(&self.directory, path)?;
            let query = match links.get(&entry) {
                Some(stored) => RepoPath::clone(stored),
                None if link => {
                    let stored = self.disk.stored_path(&self.directory, &entry)?;
                    links.insert(entry.clone(), stored.clone());
                    stored
                }
                None => entry.clone(),
            };
            let checkout_candidate =
                checkout_candidate.map(|folder| same_depth(&query, &folder).unwrap_or(folder));
            let below = &path.as_str()[entry.as_str().len()..];
            let name = RepoPath::parse(&format!("{}{below}", query.as_str()))?;
            let mut names = vec![entry];
            if names[0] != query {
                names.push(query.clone());
            }
            spellings.push(PathSpellings {
                name,
                names,
                query,
                checkout_candidate,
            });
        }
        let composed = spellings
            .iter()
            .map(|path| compose(path.name.as_str()))
            .collect::<Vec<_>>();
        if composed.iter().any(Option::is_some) && self.composes_names()? {
            for (path, name) in spellings.iter_mut().zip(composed) {
                if let Some(name) = name {
                    path.name = RepoPath::parse(&name)?;
                }
                if let Some(query) = compose(path.query.as_str()) {
                    path.names.push(RepoPath::parse(&query)?);
                }
            }
        }
        Ok(spellings)
    }
}

/// The folder of `path` at the depth of `folder`.
fn same_depth(path: &RepoPath, folder: &RepoPath) -> Option<RepoPath> {
    let depth = folder.prefixes().count();
    RepoPath::parse(path.prefixes().nth(depth - 1)?).ok()
}

#[cfg(test)]
#[path = "_tests_/path_spellings_tests.rs"]
mod path_spellings_tests;
