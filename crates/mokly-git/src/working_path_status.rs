//! Working path status from exact index entries and Git exclude rules.

use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsString;

use crate::batches::{self, MAX_ARGUMENT_BYTES, MAX_ARGUMENTS};
use crate::changes::fields;
use crate::error::Result;
use crate::identity::RepoPath;
use crate::index_paths::{INDEX_RECORDS, IndexPaths};
use crate::repository::{GitRepository, WorkingPathStatus};

impl GitRepository {
    pub(crate) fn classify_working_paths(
        &self,
        paths: &[RepoPath],
    ) -> Result<Vec<WorkingPathStatus>> {
        if paths.is_empty() {
            return Ok(Vec::new());
        }
        let mut working = Vec::with_capacity(paths.len());
        for path in paths {
            self.runner.checkpoint()?;
            working.push(self.disk.working_path(&self.directory, path)?);
        }
        let entries: Vec<_> = working.iter().map(|path| &path.entry).collect();
        let composed = self.composed_paths(&entries)?;
        let spellings: Vec<Vec<_>> = entries
            .into_iter()
            .zip(&composed)
            .map(|(entry, composed)| std::iter::once(entry).chain(composed).collect())
            .collect();
        let mut statuses: Vec<_> = {
            let mut index = IndexPaths::new(spellings.iter().flatten().copied());
            let streamed = self
                .runner
                .stream(&self.file_listing_request(&INDEX_RECORDS), &mut index);
            let index = index.finish(streamed)?;
            spellings
                .iter()
                .map(|paths| paths.iter().find_map(|path| index.status(path)))
                .collect()
        };

        let checkouts = working
            .iter()
            .zip(&statuses)
            .filter(|(_, status)| status.is_none())
            .filter_map(|(path, _)| path.checkout_candidate.as_ref());
        let nested = self.other_paths(checkouts, false)?;
        for (paths, status) in spellings.iter().zip(&mut statuses) {
            if status.is_none()
                && let Some(root) = paths.iter().find_map(|path| nested.directory(path))
            {
                *status = Some(WorkingPathStatus::NestedRepository(root.clone()));
            }
        }

        let unchecked = working
            .iter()
            .zip(&statuses)
            .filter(|(_, status)| status.is_none())
            .map(|(path, _)| path.checkout_candidate.as_ref().unwrap_or(&path.entry));
        let ignored = self.other_paths(unchecked, true)?;
        self.runner.checkpoint()?;
        Ok(spellings
            .iter()
            .zip(statuses)
            .map(|(paths, status)| {
                status.unwrap_or_else(|| {
                    if paths.iter().any(|path| ignored.contains(path)) {
                        WorkingPathStatus::Ignored
                    } else {
                        WorkingPathStatus::Untracked
                    }
                })
            })
            .collect())
    }

    /// Send the loaded spelling, because Git composes its arguments itself.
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
