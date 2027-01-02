//! Bind evidence to the selected source and dependency trees for one side.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use mokly_source_interface::error::Result;
use mokly_source_interface::read_evidence::ReadBaseline;
use mokly_source_interface::tree::Node;
use mokly_source_interface::{identity_evidence, range_evidence};

use crate::source_paths;
use crate::sources::{SideTree, SourceOrigin};

impl SideTree {
    pub(crate) fn read_identity(&self, path: &Path) -> Result<Option<String>> {
        let (tree, physical, origin) = self.selected(path)?;
        if let Some(base) = &self._base
            && matches!(origin, SourceOrigin::Repository)
            && let Ok(relative) = physical.strip_prefix(&self.root)
        {
            return self
                .dependencies
                .file_object(&base.sources.directory.join(relative));
        }
        tree.file_object(&physical)
    }
    pub(crate) fn record_observations(
        &self,
        path: &Path,
        baselines: &BTreeSet<ReadBaseline>,
    ) -> Result<()> {
        let (tree, physical, origin) = self.selected(path)?;
        let base_source = self._base.is_some() && matches!(origin, SourceOrigin::Repository);
        let loaded = |baseline| matches!(baseline, &ReadBaseline::Loaded(_));
        if base_source && baselines.iter().all(loaded) {
            return Ok(());
        }
        if let Some(base) = &self._base
            && matches!(origin, SourceOrigin::Repository)
            && let Ok(relative) = physical.strip_prefix(&self.root)
        {
            let digest = tree.digest(&physical)?;
            let mut pinned = BTreeSet::new();
            for baseline in baselines {
                match self.installed_witness(baseline, &physical) {
                    Some(file) => {
                        self.usage.linked_read(file, baseline);
                        self.dependencies.observe_input(file, baseline)?;
                    }
                    None => {
                        pinned.insert(baseline.clone());
                    }
                }
            }
            let ranges_valid = range_evidence::verify(tree, &physical, &pinned, &digest);
            for baseline in &pinned {
                let identity_valid = baseline.identity().is_none_or(|identity| {
                    identity_evidence::matches(
                        self.dependencies.as_ref(),
                        &base.sources.directory.join(relative),
                        identity,
                    )
                });
                let actual = if !identity_valid {
                    None
                } else {
                    match baseline.whole_digest() {
                        Some(_) => Some(digest.as_str()),
                        None => ranges_valid.then(|| baseline.digest()),
                    }
                };
                self.dependencies.observe_pinned_input(
                    &base.sources.directory.join(relative),
                    relative,
                    baseline,
                    actual,
                )?;
            }
            return Ok(());
        }
        if self.linked(path).is_some() {
            for baseline in baselines {
                self.usage.linked_read(&physical, baseline);
            }
        }
        tree.observe_inputs(&physical, baselines)
    }

    /// The path at which the base read a repository file of the installation.
    pub(crate) fn linked(&self, path: &Path) -> Option<PathBuf> {
        self._base.as_ref()?;
        source_paths::linked_input(&self.repository_roots, &self.root, path)
    }

    /// Project that file under its private name.
    pub(crate) fn linked_node(&self, file: &Path, name: &Path) -> Result<Option<Node>> {
        let node = self.dependencies.project(file)?;
        Ok(node.map(|node| Node {
            identity: name.into(),
            ..node
        }))
    }

    /// The file that a base witness read through an installed workspace link. The link leads
    /// to the repository of the installation, whose copy of the source is another file.
    fn installed_witness<'a>(&self, baseline: &'a ReadBaseline, source: &Path) -> Option<&'a Path> {
        let file = baseline.identity()?.canonical.as_deref()?;
        (self.source_alias(file).as_deref() == Some(source)).then_some(file)
    }
}
