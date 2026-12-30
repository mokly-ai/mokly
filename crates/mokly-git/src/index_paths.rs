//! Index records that name requested paths, filtered while Git writes them.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::io::{self, Write};
use std::mem;

use crate::command::DEFAULT_OUTPUT_LIMIT;
use crate::error::{Error, Result};
use crate::identity::RepoPath;
use crate::index_case::CaseRecords;
use crate::repository::WorkingPathStatus;

/// The `ls-files` flags that print the records of this filter.
pub(crate) const INDEX_RECORDS: [&str; 3] = ["-z", "--cached", "--format=%(objectmode)%x09%(path)"];

/// Keeps the tracked files that are requested, and the gitlinks at or above a
/// request. The kept records depend only on the requests, so the size of the
/// index has no bound. Only an unfinished record stays in `pending`.
pub(crate) struct IndexPaths<'a> {
    wanted: HashMap<&'a [u8], &'a str>,
    requests: BTreeSet<&'a str>,
    tracked: BTreeSet<&'a str>,
    submodules: BTreeMap<&'a str, RepoPath>,
    similar: Option<CaseRecords>,
    pending: Vec<u8>,
    failure: Option<Error>,
}

impl<'a> IndexPaths<'a> {
    pub(crate) fn new(requests: impl Iterator<Item = &'a RepoPath> + Clone) -> Self {
        Self {
            wanted: requests
                .clone()
                .flat_map(RepoPath::prefixes)
                .map(|path| (path.as_bytes(), path))
                .collect(),
            requests: requests.map(RepoPath::as_str).collect(),
            tracked: BTreeSet::new(),
            submodules: BTreeMap::new(),
            similar: None,
            pending: Vec::new(),
            failure: None,
        }
    }

    /// Keeps only the records that have the name of a request in any case.
    pub(crate) fn in_any_case(requests: impl Iterator<Item = &'a RepoPath>) -> Self {
        Self {
            similar: Some(CaseRecords::new(requests.flat_map(RepoPath::prefixes))),
            ..Self::new([].iter())
        }
    }

    /// The records of `in_any_case`.
    pub(crate) fn similar(self) -> CaseRecords {
        self.similar
            .unwrap_or_else(|| CaseRecords::new([].into_iter()))
    }

    /// Requires a complete listing. The failure of a record wins over the
    /// error of the stream that it stopped.
    pub(crate) fn finish(mut self, streamed: Result<()>) -> Result<Self> {
        if let Some(error) = self.failure.take() {
            return Err(error);
        }
        streamed?;
        if !self.pending.is_empty() {
            return Err(Error::MalformedOutput);
        }
        Ok(self)
    }

    pub(crate) fn status(&self, path: &RepoPath) -> Option<WorkingPathStatus> {
        if self.tracked.contains(path.as_str()) {
            return Some(WorkingPathStatus::Tracked);
        }
        path.prefixes()
            .find_map(|prefix| self.submodules.get(prefix))
            .map(|root| WorkingPathStatus::Submodule(root.clone()))
    }

    fn consume(&mut self, mut bytes: &[u8]) -> Result<()> {
        while let Some(end) = bytes.iter().position(|byte| *byte == 0) {
            if self.pending.is_empty() {
                self.record(&bytes[..end])?;
            } else {
                self.pending.extend_from_slice(&bytes[..end]);
                let record = mem::take(&mut self.pending);
                self.record(&record)?;
            }
            bytes = &bytes[end + 1..];
        }
        if bytes.len() > DEFAULT_OUTPUT_LIMIT - self.pending.len() {
            return Err(Error::OutputLimit {
                limit: DEFAULT_OUTPUT_LIMIT,
            });
        }
        self.pending.extend_from_slice(bytes);
        Ok(())
    }

    fn record(&mut self, record: &[u8]) -> Result<()> {
        let Some(tab) = record.iter().position(|byte| *byte == b'\t') else {
            return Err(Error::MalformedOutput);
        };
        let submodule = &record[..tab] == b"160000";
        if let Some(similar) = &mut self.similar {
            similar.add(&record[tab + 1..], submodule);
            return Ok(());
        }
        let Some(&path) = self.wanted.get(&record[tab + 1..]) else {
            return Ok(());
        };
        if submodule {
            self.submodules.insert(path, RepoPath::parse(path)?);
        } else if self.requests.contains(path) {
            self.tracked.insert(path);
        }
        Ok(())
    }
}

impl Write for IndexPaths<'_> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        if self.failure.is_none()
            && let Err(error) = self.consume(bytes)
        {
            self.failure = Some(error);
        }
        if self.failure.is_some() {
            return Err(io::Error::other("the index listing stopped"));
        }
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/index_paths_tests.rs"]
mod index_paths_tests;
