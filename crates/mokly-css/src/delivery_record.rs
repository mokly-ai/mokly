//! The stylesheets that earlier roots delivered, which later roots drop.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_source_interface::tree::SourceTree;
use serde::Serialize;

use crate::types::Bundle;

/// Delivered stylesheets, apart from the names that watches and source protection keep.
#[derive(Clone, Debug, Default, Eq, PartialEq, Serialize)]
pub struct DeliveryRecord {
    /// Plain stylesheets, by the repository-relative path of the physical file.
    pub files: BTreeSet<String>,
    /// CSS Modules, by the path of their class map, which scopes the class names.
    pub modules: BTreeSet<String>,
}

impl DeliveryRecord {
    /// The stylesheets that a bundle delivered. `physical` gives the physical path of a
    /// plain stylesheet.
    pub fn of(bundle: &Bundle, physical: impl Fn(&str) -> String) -> Self {
        let (modules, files): (_, BTreeSet<_>) = bundle
            .delivered
            .iter()
            .cloned()
            .partition(|path| bundle.css_modules.contains_key(path));
        Self {
            files: files.iter().map(|path| physical(path)).collect(),
            modules,
        }
    }

    /// Whether the record holds the stylesheet that `path` reaches. A CSS Module matches
    /// under the same path only, and a plain stylesheet under every path of its file.
    /// `physical` gives the physical path of a plain stylesheet.
    pub fn holds(&self, path: &str, module: bool, physical: impl FnOnce(&str) -> String) -> bool {
        if module {
            self.modules.contains(path)
        } else {
            !self.files.is_empty() && self.files.contains(&physical(path))
        }
    }

    /// Add the stylesheets of another record.
    pub fn extend(&mut self, other: &Self) {
        self.files.extend(other.files.iter().cloned());
        self.modules.extend(other.modules.iter().cloned());
    }

    /// Keep the stylesheets that another record also holds.
    pub fn intersect(&mut self, other: &Self) {
        self.files.retain(|file| other.files.contains(file));
        self.modules.retain(|module| other.modules.contains(module));
    }
}

/// The repository-relative path of the physical file that `path` reaches through any
/// links, or `path` itself when the tree gives no file below `root`.
pub fn physical_path(tree: &dyn SourceTree, root: &Path, path: &str) -> String {
    tree.physical(&root.join(path))
        .ok()
        .flatten()
        .and_then(|physical| {
            let relative = physical.strip_prefix(root).ok()?;
            Some(relative.to_string_lossy().replace('\\', "/"))
        })
        .unwrap_or_else(|| path.into())
}
