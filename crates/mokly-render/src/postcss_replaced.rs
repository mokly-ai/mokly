//! The files that changed after the plugins of a good result read them.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use mokly_sidecar::postcss_evidence::{Evidence, Read};
use mokly_source_interface::error::SourceError;
use mokly_source_interface::range_evidence;
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::read_states::ReadStates;
use mokly_source_interface::tree::SourceTree;

/// The bytes that the plugins read last, by the name of each file.
#[derive(Clone, Default)]
pub(crate) struct LastReads(BTreeMap<String, Versions>);

/// The last read of one file in each result.
#[derive(Clone, Default)]
struct Versions {
    whole: BTreeSet<String>,
    ranges: BTreeSet<ReadBaseline>,
}

impl LastReads {
    /// Add the last reads of one result. `name` gives the repository name of a path.
    pub(crate) fn add(&mut self, evidence: &Evidence, name: impl Fn(&str) -> Option<String>) {
        let mut whole = BTreeMap::new();
        let mut ranges = BTreeMap::new();
        for read in &evidence.reads {
            match read {
                Read::WholeFile { path, digest, .. } => {
                    whole.insert(path, digest);
                }
                Read::ByteRange {
                    path,
                    digest,
                    offset,
                    length,
                    requested,
                    ..
                } => {
                    let range = ReadBaseline::ObservedRange {
                        offset: *offset,
                        length: *length,
                        requested: *requested,
                        digest: digest.clone(),
                        identity: None,
                    };
                    ranges.insert((path, offset, requested), range);
                }
            }
        }
        for (path, digest) in whole {
            if let Some(name) = name(path) {
                self.0.entry(name).or_default().whole.insert(digest.clone());
            }
        }
        for ((path, ..), range) in ranges {
            if let Some(name) = name(path) {
                self.0.entry(name).or_default().ranges.insert(range);
            }
        }
    }

    /// The files that have other bytes now, or that are gone. `states` first gets the state of
    /// each file, so a change after this check counts too.
    pub(crate) fn replaced(
        &self,
        source_root: &Path,
        sources: &dyn SourceTree,
        states: &ReadStates,
    ) -> BTreeSet<String> {
        let changed = |(name, versions): &(&String, &Versions)| {
            versions.changed(&source_root.join(name), sources, states)
        };
        let replaced = self.0.iter().filter(changed);
        replaced.map(|(name, _)| name.clone()).collect()
    }
}

impl Versions {
    /// A file that cannot be read again counts as unchanged.
    fn changed(&self, path: &Path, sources: &dyn SourceTree, states: &ReadStates) -> bool {
        states.observe(path);
        let file = match sources.project(path) {
            Ok(Some(node)) => node.identity,
            Ok(None) => return true,
            Err(_) => return false,
        };
        states.observe(&file);
        let digest = match sources.digest_unretained(&file) {
            Ok(digest) => digest,
            Err(error) => {
                return error.is_vanished() || matches!(error, SourceError::Changed { .. });
            }
        };
        if self.whole.is_empty() {
            return !range_evidence::verify(sources, &file, &self.ranges, &digest);
        }
        self.whole.iter().any(|read| *read != digest)
    }
}

#[cfg(test)]
#[path = "_tests_/postcss_last_reads_tests.rs"]
mod postcss_last_reads_tests;
