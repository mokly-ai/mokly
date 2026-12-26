//! The physical files behind the logical dependency names of one side.

use std::path::{Path, PathBuf};

use mokly_compare::ancestor_roots;
use mokly_source_interface::error::Result;

use crate::source_paths::{self, INSTALLED_INPUT_PREFIX};
use crate::sources::SideTree;

impl SideTree {
    /// The repository path of the file that a logical path reaches, or, inside a
    /// dependency root, the logical name of its real path. So a file has one physical
    /// path under every link. Files of two dependency roots, or a tracked file and an
    /// installed copy of it, never share one. A projection keeps the logical path instead.
    pub(crate) fn physical_file(&self, path: &Path) -> Result<Option<PathBuf>> {
        if let Some((source, _)) = self.source(path)? {
            let logical = source
                .strip_prefix(&self.root)
                .ok()
                .map(|name| name.to_string_lossy().replace('\\', "/"))
                .and_then(|name| source_paths::logical_source(&self.aliases, &name));
            return Ok(Some(logical.map_or(source, |name| self.root.join(name))));
        }
        let Some((_, installed, _)) = self.mapped(path) else {
            return self.sources.physical(path);
        };
        let Some(node) = self.dependencies.project(&installed)? else {
            return Ok(None);
        };
        if let Some(source) = self.source_alias(&node.identity) {
            return self.sources.physical(&source);
        }
        let selected = self
            .dependency_roots
            .iter()
            .enumerate()
            .map(|(index, root)| {
                (
                    root.as_path(),
                    self.root.join(ancestor_roots::logical(index)),
                )
            });
        for (root, logical) in selected.chain([(self.installation(), self.root.clone())]) {
            let real = self.dependencies.project(root)?.map(|root| root.identity);
            let below = real
                .as_deref()
                .into_iter()
                .chain([root])
                .find_map(|root| node.identity.strip_prefix(root).ok());
            if let Some(below) = below {
                let logical = logical.join(below);
                return Ok(Some(if self.source(&logical)?.is_some() {
                    self.installed_name(&logical)
                } else {
                    logical
                }));
            }
        }
        Ok(Some(path.into()))
    }

    /// The repository path of a real path that no dependency root holds.
    pub(crate) fn source_alias(&self, identity: &Path) -> Option<PathBuf> {
        if self
            .dependency_roots
            .iter()
            .any(|root| identity.starts_with(root))
        {
            return None;
        }
        if identity
            .components()
            .any(|part| part.as_os_str() == "node_modules")
        {
            return None;
        }
        self.repository_roots
            .iter()
            .find_map(|root| identity.strip_prefix(root).ok())
            .map(|relative| self.root.join(relative))
    }

    /// The reserved name of an installed file whose logical name reads a tracked copy.
    fn installed_name(&self, logical: &Path) -> PathBuf {
        let name = logical.strip_prefix(&self.root).unwrap_or(logical);
        self.root.join(INSTALLED_INPUT_PREFIX).join(name)
    }
}
