//! Configuration input witnesses of each Storybook folder, and the
//! observations of all loaded folders.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use mokly_source_interface::read_evidence::ReadEvidence;
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::config::relative;
use crate::config_types::ResolvedConfig;

use super::MainFile;

/// File observations of Storybook configuration and its candidate paths.
#[derive(Debug, Default, PartialEq)]
pub struct StorybookInputs {
    /// All distinct contents observed for each file name.
    pub versions: ReadEvidence,
    /// Absence remains observable even if another load found the same file.
    pub absent: BTreeSet<String>,
    /// Main candidates that could not supply a digest and still need watches.
    pub unreadable: BTreeSet<String>,
}

impl StorybookInputs {
    pub(super) fn with_projected_aliases(mut self, tree: &dyn SourceTree, root: &Path) -> Self {
        let alias = |path: &str| {
            let node = tree.project(&root.join(path)).ok().flatten()?;
            if node.kind != FileKind::File || !node.identity.starts_with(root) {
                return None;
            }
            let name = relative(&node.identity, root);
            (name != path).then_some(name)
        };
        let projected: Vec<_> = self
            .versions
            .inputs
            .iter()
            .filter_map(|(path, versions)| Some((alias(path)?, versions.clone())))
            .collect();
        for (name, versions) in projected {
            self.versions
                .inputs
                .entry(name)
                .or_default()
                .extend(versions);
        }
        let projected: Vec<_> = self
            .unreadable
            .iter()
            .filter_map(|path| alias(path))
            .collect();
        self.unreadable.extend(projected);
        self
    }
}

impl ResolvedConfig {
    /// Local input paths and all versions for watch.
    pub fn storybook_inputs(&self) -> BTreeMap<&str, BTreeSet<Option<&str>>> {
        self.observed_storybook_inputs(false)
    }

    /// Inputs of Storybook folders that select render sources.
    pub fn storybook_discovery_inputs(&self) -> BTreeMap<&str, BTreeSet<Option<&str>>> {
        self.observed_storybook_inputs(true)
    }

    /// Dependency directories used by Storybook folders that select render sources.
    pub fn storybook_discovery_dependency_directories(&self) -> impl Iterator<Item = &str> {
        self.storybook_files(true)
            .flat_map(|main| main.dependency_directories.iter().map(String::as_str))
    }

    fn observed_storybook_inputs(
        &self,
        discovery_only: bool,
    ) -> BTreeMap<&str, BTreeSet<Option<&str>>> {
        let mut inputs = BTreeMap::<_, BTreeSet<_>>::new();
        for main in self.storybook_files(discovery_only) {
            for (path, versions) in &main.inputs.versions.inputs {
                let digests = versions.iter().filter_map(|version| version.whole_digest());
                inputs
                    .entry(path.as_str())
                    .or_default()
                    .extend(digests.map(Some));
            }
            for path in &main.inputs.absent {
                inputs.entry(path.as_str()).or_default().insert(None);
            }
            for path in &main.inputs.unreadable {
                inputs.entry(path.as_str()).or_default();
            }
        }
        inputs
    }

    /// Merge the file observations of all loaded folders.
    pub fn storybook_evidence(&self) -> StorybookInputs {
        let mut inputs = StorybookInputs::default();
        for main in self.storybook_files(false) {
            inputs.versions.extend(main.inputs.versions.clone());
            inputs.absent.extend(main.inputs.absent.iter().cloned());
            inputs
                .unreadable
                .extend(main.inputs.unreadable.iter().cloned());
        }
        inputs
    }

    /// Repository files attempted by Storybook, for output protection.
    pub fn storybook_read_paths(&self) -> impl Iterator<Item = &str> {
        self.storybook_files(false).flat_map(|main| {
            main.inputs
                .versions
                .inputs
                .keys()
                .chain(&main.inputs.unreadable)
                .map(String::as_str)
        })
    }

    fn storybook_files(&self, discovery_only: bool) -> impl Iterator<Item = &MainFile> {
        self.roots
            .chunk_by(|left, right| {
                left.storybook.configured_index == right.storybook.configured_index
            })
            .filter_map(move |roots| {
                let root = roots.first()?;
                if discovery_only && !root.from_storybook_main() {
                    return None;
                }
                root.storybook.main.as_deref()
            })
    }
}
