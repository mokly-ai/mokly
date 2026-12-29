//! Working path status from exact index entries and Git exclude rules.

use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsString;

use crate::batches::{self, MAX_ARGUMENT_BYTES, MAX_ARGUMENTS};
use crate::changes::fields;
use crate::error::Result;
use crate::identity::RepoPath;
use crate::index_paths::{INDEX_RECORDS, IndexPaths};
use crate::repository::{ClassifiedPath, GitRepository, WorkingPathStatus};

impl GitRepository {
    pub(crate) fn classify_working_paths(&self, paths: &[RepoPath]) -> Result<Vec<ClassifiedPath>> {
        if paths.is_empty() {
            return Ok(Vec::new());
        }
        let paths = self.path_spellings(paths)?;
        let mut statuses: Vec<_> = {
            let mut index = IndexPaths::new(paths.iter().flat_map(|path| &path.names));
            let streamed = self
                .runner
                .stream(&self.file_listing_request(&INDEX_RECORDS), &mut index);
            let index = index.finish(streamed)?;
            paths
                .iter()
                .map(|path| path.find(|name| index.status(name)))
                .collect()
        };

        let checkouts = paths
            .iter()
            .zip(&statuses)
            .filter(|(_, status)| status.is_none())
            .filter_map(|(path, _)| path.checkout_candidate.as_ref());
        let nested = self.other_paths(checkouts, false)?;
        for (path, status) in paths.iter().zip(&mut statuses) {
            if status.is_none()
                && let Some(root) = path.find(|name| nested.directory(name).cloned())
            {
                *status = Some(WorkingPathStatus::NestedRepository(root));
            }
        }

        let unchecked = paths
            .iter()
            .zip(&statuses)
            .filter(|(_, status)| status.is_none())
            .map(|(path, _)| path.checkout_candidate.as_ref().unwrap_or(&path.query));
        let ignored = self.other_paths(unchecked, true)?;
        self.runner.checkpoint()?;
        Ok(paths
            .into_iter()
            .zip(statuses)
            .map(|(path, status)| ClassifiedPath {
                status: status.unwrap_or_else(|| {
                    if path.names.iter().any(|name| ignored.contains(name)) {
                        WorkingPathStatus::Ignored
                    } else {
                        WorkingPathStatus::Untracked
                    }
                }),
                name: path.name,
            })
            .collect())
    }

    /// Include paths with index type conflicts so a nested checkout that
    /// replaces an indexed file still appears with its directory marker.
    fn other_paths<'a>(
        &self,
        paths: impl Iterator<Item = &'a RepoPath>,
        ignored: bool,
    ) -> Result<OtherPaths> {
        let paths: BTreeSet<_> = paths.map(|path| OsString::from(path.as_str())).collect();
        let paths: Vec<_> = paths.into_iter().collect();
        let mut flags = vec!["-z", "--others", "--killed", "--exclude-standard"];
        if ignored {
            flags.push("--ignored");
        }
        flags.push("--");
        let mut request = self.file_listing_request(&flags);
        let mut listing = OtherPaths::default();
        for args in batches::split(&request.args, &paths, MAX_ARGUMENTS, MAX_ARGUMENT_BYTES)? {
            request.args = args;
            listing.add(&self.runner.run(&request)?.stdout, ignored)?;
        }
        Ok(listing)
    }
}

#[derive(Default)]
struct OtherPaths {
    files: BTreeSet<String>,
    directories: BTreeMap<String, RepoPath>,
}

impl OtherPaths {
    fn add(&mut self, output: &[u8], keep_files: bool) -> Result<()> {
        for field in fields(output)? {
            let Ok(path) = std::str::from_utf8(field) else {
                continue;
            };
            if let Some(directory) = path.strip_suffix('/') {
                self.directories
                    .insert(directory.to_owned(), RepoPath::parse(directory)?);
            } else if keep_files {
                self.files.insert(path.to_owned());
            }
        }
        Ok(())
    }

    fn contains(&self, path: &RepoPath) -> bool {
        self.files.contains(path.as_str()) || self.directory(path).is_some()
    }

    fn directory(&self, path: &RepoPath) -> Option<&RepoPath> {
        path.prefixes()
            .find_map(|prefix| self.directories.get(prefix))
    }
}
