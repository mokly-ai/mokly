//! Retain only ancestor dependency directories that the current render actually reads.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Mutex;

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_compare::ancestor_roots::dependency_directory;
use mokly_compare::base_freshness::LinkedReads;
use mokly_source_interface::read_evidence::ReadBaseline;

use crate::runtime::Runtime;

/// Observed dependency reads used when selecting a historical installation.
#[cfg_attr(test, unimock::unimock(api = DependencyUsageMock))]
pub trait DependencyUsage: Send + Sync {
    /// Record a resolved module or stylesheet in its side's logical namespace.
    fn record(&self, aliases: &BTreeMap<String, String>, path: &str);
    /// Record lookup outside configured roots; retain supported repository directories.
    fn unmapped(&self, directory: &str);
    /// Used directories outside the supported base lookup.
    fn unmapped_directories(&self) -> Vec<String>;
    /// Repository-relative node_modules directories used by the current side.
    fn directories(&self) -> Vec<String>;
    /// Record a read of a repository file of the installation through a link of it.
    fn linked_read(&self, file: &Path, read: &ReadBaseline);
    /// The shared record of [`DependencyUsage::linked_read`], which also gets later reads.
    fn linked_reads(&self) -> LinkedReads;
}

/// The dependency directories that one configuration uses, sorted and without repeats.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UsedDirectories {
    /// The repository-relative directories that a base install can hold.
    pub directories: Vec<String>,
    /// The directories outside the supported base lookup.
    pub unmapped: Vec<String>,
}

impl Runtime {
    /// The recorded directories, and those that `main.*` used to select the sources of `config`.
    /// A later configuration can stop such a use, so the record does not hold them.
    pub fn used_directories(&self, config: &ResolvedConfig) -> UsedDirectories {
        let mut directories = BTreeSet::from_iter(self.dependency_usage.directories());
        let mut unmapped = BTreeSet::from_iter(self.dependency_usage.unmapped_directories());
        for directory in config.storybook_discovery_dependency_directories() {
            let used = if supported(directory) {
                &mut directories
            } else {
                &mut unmapped
            };
            used.insert(directory.into());
        }
        UsedDirectories {
            directories: Vec::from_iter(directories),
            unmapped: Vec::from_iter(unmapped),
        }
    }
}

/// Whether a base install can hold `directory`.
fn supported(directory: &str) -> bool {
    dependency_directory(directory).as_deref() == Some(directory)
}

#[derive(Default)]
pub(crate) struct UsedDependencies {
    mapped: Mutex<BTreeSet<String>>,
    unmapped: Mutex<BTreeSet<String>>,
    linked: LinkedReads,
}
impl DependencyUsage for UsedDependencies {
    fn record(&self, aliases: &BTreeMap<String, String>, path: &str) {
        let prefix = if let Some(rest) = path.strip_prefix("node_modules/.mokly-roots/") {
            let Some((index, _)) = rest.split_once('/') else {
                return;
            };
            format!("node_modules/.mokly-roots/{index}")
        } else if path.starts_with("node_modules/") {
            "node_modules".into()
        } else {
            let parts: Vec<_> = path.split('/').collect();
            if let Some(index) = parts.iter().position(|part| *part == "node_modules") {
                self.unmapped(&parts[..=index].join("/"));
            }
            return;
        };
        if let Some((authored, _)) = aliases
            .iter()
            .filter(|(_, logical)| **logical == prefix)
            .max_by_key(|(authored, _)| authored.len())
        {
            self.mapped
                .lock()
                .unwrap_or_else(|error| error.into_inner())
                .insert(authored.clone());
        }
    }

    fn unmapped(&self, directory: &str) {
        let directories = if supported(directory) {
            &self.mapped
        } else {
            &self.unmapped
        };
        directories
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .insert(directory.into());
    }
    fn unmapped_directories(&self) -> Vec<String> {
        self.unmapped
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .iter()
            .cloned()
            .collect()
    }
    fn directories(&self) -> Vec<String> {
        self.mapped
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .iter()
            .cloned()
            .collect()
    }
    fn linked_read(&self, file: &Path, read: &ReadBaseline) {
        self.linked.insert(file, read);
    }
    fn linked_reads(&self) -> LinkedReads {
        self.linked.clone()
    }
}

#[cfg(test)]
#[path = "_tests_/dependency_usage_tests.rs"]
mod dependency_usage_tests;
