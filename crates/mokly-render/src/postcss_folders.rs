//! The folders that consumer plugins reported, as the watch plan takes them.

use std::path::{Path, PathBuf};

use mokly_catalogue::config::{normalize, relative};
use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_sidecar::results::{Dependency, DependencyKind};
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::postcss_scan::glob;

/// The glob of a report without one.
pub(crate) const EVERY_FILE: &str = "**/*";

/// The checkout and the stylesheet of one transform.
#[derive(Clone, Copy)]
pub(crate) struct Report<'a> {
    pub(crate) root: &'a Path,
    /// The source root that the sidecar gives its paths in.
    pub(crate) physical_root: &'a Path,
    pub(crate) stylesheet: &'a str,
}

impl Report<'_> {
    /// The path of `dependency` in the checkout, or none outside the source root.
    pub(crate) fn path(&self, dependency: &Dependency) -> Option<PathBuf> {
        let folder = Path::new(self.stylesheet).parent().unwrap_or(Path::new(""));
        let physical = normalize(&self.physical_root.join(folder).join(&dependency.path));
        let logical = physical.strip_prefix(self.physical_root).ok()?;
        Some(self.root.join(logical))
    }

    /// Whether the real path `identity` is an input: it is in the checkout and in no package.
    pub(crate) fn admits(&self, identity: &Path) -> bool {
        identity.starts_with(self.root)
            && identity
                .components()
                .all(|part| part.as_os_str() != "node_modules")
    }

    /// The watches of a reported folder: its written path and its real one.
    pub(crate) fn watches(
        &self,
        path: &Path,
        identity: &Path,
        glob: &str,
        origin: &PluginInput,
    ) -> [DirectoryDependency; 2] {
        [path, identity].map(|watch| DirectoryDependency {
            path: relative(watch, self.root),
            glob: glob.into(),
            origin: origin.clone(),
        })
    }

    /// The origin of `dependency` without load evidence.
    pub(crate) fn origin(&self, dependency: &Dependency) -> PluginInput {
        PluginInput {
            plugin: dependency
                .plugin
                .clone()
                .unwrap_or_else(|| "unknown".into()),
            stylesheet: self.stylesheet.into(),
            import: None,
        }
    }

    /// The watches of the folders that a transform of a failed stylesheet reported. A folder that
    /// a good result cannot have stays out, because the failure already has its own text.
    pub(crate) fn folders<'d>(
        &self,
        tree: &dyn SourceTree,
        dependencies: impl IntoIterator<Item = &'d Dependency>,
    ) -> Vec<DirectoryDependency> {
        let folders = dependencies
            .into_iter()
            .filter(|dependency| matches!(dependency.kind, DependencyKind::Directory));
        folders
            .filter_map(|dependency| {
                let pattern = dependency.glob.as_deref().unwrap_or(EVERY_FILE);
                glob(pattern).ok()?;
                let path = self.path(dependency)?;
                let node = tree.project(&path).ok()??;
                let admitted = node.kind == FileKind::Directory && self.admits(&node.identity);
                admitted
                    .then(|| self.watches(&path, &node.identity, pattern, &self.origin(dependency)))
            })
            .flatten()
            .collect()
    }
}
