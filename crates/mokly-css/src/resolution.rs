//! Consumer-compatible stylesheet resolution settings.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_source_interface::tree::SourceTree;

use crate::workspace_sources;

/// Workspace source overrides from one configuration. A value of `None` ends layout lookup.
pub type SourcePackages = BTreeMap<String, Option<BTreeMap<String, String>>>;

/// Pure resolution settings shared with the sidecar's consumer module graph.
#[derive(Clone, Debug, Default)]
pub struct Resolution {
    /// Configuration directory, relative to the repository; empty for its root.
    pub config_directory: String,
    /// Bare aliases, resolved from the configuration directory before package roots.
    pub aliases: BTreeMap<String, String>,
    /// Consumer export conditions, or esbuild's default when absent. CSS adds style and Node defaults.
    pub conditions: Option<Vec<String>>,
    /// Package fields after style; main and module apply when empty.
    pub main_fields: Vec<String>,
    /// Configured package roots mapped to ordered logical node_modules directories.
    pub dependency_roots: Vec<String>,
    /// Ancestor node_modules directories mapped to their selected logical roots.
    pub dependency_aliases: BTreeMap<String, String>,
    /// Logical dependency roots mapped to the repository folder of their real path. A root
    /// outside the repository has none.
    pub dependency_folders: BTreeMap<String, String>,
    /// Absolute folders whose files this tree holds under the same relative paths.
    pub repository_roots: Vec<PathBuf>,
    /// Extension lookup order, or the consumer bundler defaults.
    pub extensions: Vec<String>,
    /// Workspace source overrides in layout order.
    pub source_packages: Vec<SourcePackages>,
}

impl Resolution {
    /// Find the source that a missing workspace build file can recover.
    pub fn workspace_source(
        &self,
        tree: &dyn SourceTree,
        root: &Path,
        target: &Path,
    ) -> Option<PathBuf> {
        workspace_sources::source(tree, root, target, self)
    }

    /// Return the package name when a layout can apply to the package target.
    pub fn workspace_override_hint(
        &self,
        tree: &dyn SourceTree,
        root: &Path,
        target: &Path,
    ) -> Option<String> {
        workspace_sources::override_hint(tree, root, target, self)
    }

    /// The request that the longest matching alias gives for an import, and whether one matches.
    pub(crate) fn alias(&self, specifier: &str) -> (String, bool) {
        if let Some((name, replacement)) = self
            .aliases
            .iter()
            .filter(|(name, _)| {
                specifier == *name
                    || specifier
                        .strip_prefix(name.as_str())
                        .is_some_and(|rest| rest.starts_with('/'))
            })
            .max_by_key(|(name, _)| name.len())
        {
            return (replacement.clone() + &specifier[name.len()..], true);
        }
        (specifier.into(), false)
    }

    /// Extensions that an `@import` tries, in the consumer's lookup order. As esbuild, it
    /// leaves out each extension that ends in one of a script, JSON, or text.
    pub(crate) fn stylesheet_extensions(&self) -> impl Iterator<Item = &str> {
        const OTHER: [&str; 10] = [
            ".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".json", ".txt",
        ];
        self.extension_order()
            .filter(|extension| !OTHER.iter().any(|other| extension.ends_with(other)))
    }

    /// Extensions in the consumer's lookup order.
    pub(crate) fn extension_order(&self) -> impl Iterator<Item = &str> {
        let defaults = [".tsx", ".ts", ".jsx", ".js", ".css", ".json"];
        self.extensions
            .is_empty()
            .then_some(defaults)
            .into_iter()
            .flatten()
            .chain(self.extensions.iter().map(String::as_str))
    }
}
