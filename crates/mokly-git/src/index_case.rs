//! Index records whose names differ from a requested path only in letter case.

use std::collections::HashMap;

use crate::error::Result;
use crate::identity::RepoPath;
use crate::index_paths::{INDEX_RECORDS, IndexPaths};
use crate::path_spellings::PathSpellings;
use crate::repository::{GitRepository, WorkingPathStatus};
use crate::stored_names::{Folders, ignore_case};

/// The records of one name in any case. The spelling of several records is no
/// use, so an index with many of them needs no more memory.
enum Found {
    None,
    One { record: String, submodule: bool },
    Several,
}

/// Keeps the only record that has the name of a requested path, or of a folder
/// on it, in any case. A listing gives each record once, so the check of a record
/// must stay cheap: most of them already differ in their length.
pub(crate) struct CaseRecords {
    records: HashMap<Vec<u8>, Found>,
    /// Whether a requested ASCII name has the length of the index.
    lengths: Vec<bool>,
    /// Whether a requested name is not ASCII.
    letters: bool,
    name: Vec<u8>,
}

impl CaseRecords {
    pub(crate) fn new<'a>(requests: impl Iterator<Item = &'a str>) -> Self {
        let mut records = HashMap::new();
        let mut lengths = Vec::new();
        let mut letters = false;
        for path in requests {
            if path.is_ascii() {
                lengths.resize(lengths.len().max(path.len() + 1), false);
                lengths[path.len()] = true;
            } else {
                letters = true;
            }
            records.insert(index_case(path).into_bytes(), Found::None);
        }
        Self {
            records,
            lengths,
            letters,
            name: Vec::new(),
        }
    }

    pub(crate) fn add(&mut self, path: &[u8], submodule: bool) {
        self.name.clear();
        if path.is_ascii() {
            if self.lengths.get(path.len()) != Some(&true) {
                return;
            }
            self.name.extend(path.iter().map(u8::to_ascii_uppercase));
        } else if self.letters
            && let Ok(path) = std::str::from_utf8(path)
        {
            self.name.extend(index_case(path).into_bytes());
        } else {
            return;
        }
        if let Some(found) = self.records.get_mut(&self.name)
            && let Ok(path) = std::str::from_utf8(path)
        {
            *found = match found {
                Found::None => Found::One {
                    record: path.to_owned(),
                    submodule,
                },
                // An unmerged file has several records of one name.
                Found::One { record, .. } if record == path => return,
                _ => Found::Several,
            };
        }
    }

    /// The only record of `path`, and whether it is a submodule.
    fn only(&self, path: &str) -> Option<(&str, bool)> {
        match self.records.get(index_case(path).as_bytes())? {
            Found::One { record, submodule } => Some((record, *submodule)),
            Found::None | Found::Several => None,
        }
    }
}

/// The name for a comparison in the way of Git. Windows ignores the case of each
/// letter in the folders that it opens. Git for Windows then compares the last
/// part itself, and ignores only the case of ASCII letters.
fn index_case(name: &str) -> String {
    let split = name.rfind('/').filter(|_| cfg!(windows));
    let (folder, file) = name.split_at(split.unwrap_or(0));
    let file = if cfg!(windows) {
        file.to_ascii_uppercase()
    } else {
        ignore_case(file)
    };
    ignore_case(folder) + &file
}

impl GitRepository {
    /// After a rename that changes only the case, Git keeps the old name in the
    /// index when `core.ignoreCase` is on. Give each path without a status the
    /// status of such a record. Only such a path needs a second index listing.
    pub(crate) fn ignore_index_case(
        &self,
        paths: &[PathSpellings],
        statuses: &mut [Option<WorkingPathStatus>],
    ) -> Result<()> {
        let mut unknown: Vec<_> = paths
            .iter()
            .zip(statuses)
            .filter(|(_, status)| status.is_none())
            .collect();
        if unknown.is_empty() || !self.setting("core.ignoreCase")? {
            return Ok(());
        }
        let mut index = IndexPaths::in_any_case(unknown.iter().flat_map(|(path, _)| &path.names));
        let streamed = self
            .runner
            .stream(&self.file_listing_request(&INDEX_RECORDS), &mut index);
        let records = index.finish(streamed)?.similar();
        let mut folders = Folders::new(self.disk.as_ref(), &self.directory);
        for (path, status) in &mut unknown {
            let record = path
                .names
                .iter()
                .flat_map(|name| similar(&records, name))
                .find(|(name, record, _)| folders.one_entry(name, record) && self.opens(record));
            if let Some((_, record, submodule)) = record {
                **status = Some(if submodule {
                    WorkingPathStatus::Submodule(RepoPath::parse(record)?)
                } else {
                    WorkingPathStatus::Tracked
                });
            }
        }
        Ok(())
    }

    /// A copied configuration can turn `core.ignoreCase` on for a volume that
    /// keeps the two names apart.
    fn opens(&self, record: &str) -> bool {
        self.disk.canonicalize(&self.directory.join(record)).is_ok()
    }
}

/// The record of the file `path`, and then those of the submodules above it.
fn similar<'a>(
    records: &'a CaseRecords,
    path: &'a RepoPath,
) -> impl Iterator<Item = (&'a str, &'a str, bool)> {
    let file = records.only(path.as_str()).filter(|record| !record.1);
    let submodules = path.prefixes().filter_map(|prefix| {
        let (record, submodule) = records.only(prefix)?;
        submodule.then_some((prefix, record, true))
    });
    file.map(|(record, _)| (path.as_str(), record, false))
        .into_iter()
        .chain(submodules)
}

#[cfg(test)]
#[path = "_tests_/index_case_tests.rs"]
mod index_case_tests;
