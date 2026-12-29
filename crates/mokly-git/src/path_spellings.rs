//! The spellings of a loaded path that can name it in a Git record.

use crate::composed_names::compose;
use crate::disk::WorkingPath;
use crate::error::Result;
use crate::identity::RepoPath;
use crate::repository::GitRepository;
use crate::stored_names::Folders;

/// One loaded path, in the spelling of the load and in the spelling of Git.
pub(crate) struct PathSpellings {
    /// The one name of the whole path, for each spelling that loads the file.
    pub(crate) name: RepoPath,
    /// The loaded spelling first, and then each different spelling of Git.
    pub(crate) names: Vec<RepoPath>,
    /// The questions to Git: first the loaded spelling, and then the stored one
    /// when it differs. Git applies an ignore rule to the spelling of its
    /// argument, so the stored spelling cannot replace the loaded one.
    pub(crate) queries: Vec<Query>,
}

/// One path to list, in one spelling.
pub(crate) struct Query {
    pub(crate) path: RepoPath,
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
    /// a link needs its stored name. Git composes its arguments itself, so a
    /// query keeps each decomposed name.
    pub(crate) fn path_spellings(&self, paths: &[RepoPath]) -> Result<Vec<PathSpellings>> {
        let mut spellings = Vec::with_capacity(paths.len());
        let mut folders = Folders::new(self.disk.as_ref(), &self.directory);
        for path in paths {
            self.runner.checkpoint()?;
            let WorkingPath {
                entry,
                link,
                checkout_candidate,
            } = self.disk.working_path(&self.directory, path)?;
            let name = if link {
                folders.stored(path)?
            } else {
                path.clone()
            };
            let stored = same_depth(&name, &entry).filter(|stored| *stored != entry);
            let mut queries = vec![Query {
                path: entry,
                checkout_candidate,
            }];
            if let Some(stored) = stored {
                let folder = queries[0].checkout_candidate.as_ref();
                queries.push(Query {
                    checkout_candidate: folder.and_then(|folder| same_depth(&stored, folder)),
                    path: stored,
                });
            }
            spellings.push(PathSpellings {
                name,
                names: queries.iter().map(|query| query.path.clone()).collect(),
                queries,
            });
        }
        let composed = spellings
            .iter()
            .map(|path| compose(path.name.as_str()))
            .collect::<Vec<_>>();
        if composed.iter().any(Option::is_some) && self.composes_names()? {
            for (path, name) in spellings.iter_mut().zip(composed) {
                if let Some(name) = name
                    && !folders.separate(&path.name, &name)
                {
                    path.name = RepoPath::parse(&name)?;
                    let stored = path.names.last().map(RepoPath::as_str);
                    if let Some(composed) = stored.and_then(compose) {
                        path.names.push(RepoPath::parse(&composed)?);
                    }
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
