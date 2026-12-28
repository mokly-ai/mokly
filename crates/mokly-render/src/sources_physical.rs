//! The physical files behind the logical dependency names of one side.

use std::path::{Path, PathBuf};

use mokly_compare::ancestor_roots;
use mokly_source_interface::error::Result;

use crate::source_paths::{self, INSTALLED_INPUT_PREFIX};
use crate::sources::SideTree;
use crate::sources_links::Place;

impl SideTree {
    /// The repository path of the file that a logical path reaches, or, inside a
    /// dependency root, the logical name of its real path. So a file has one physical
    /// path under every link. Files of two dependency roots, or a tracked file and an
    /// installed copy of it, never share one. A projection keeps the logical path instead.
    pub(crate) fn physical_file(&self, path: &Path) -> Result<Option<PathBuf>> {
        if let Some(source) = self.tracked(path)? {
            return Ok(Some(self.source_name(source)));
        }
        let mapped = self.mapped(path).map(|(_, installed, _)| installed);
        let file = mapped.as_deref().unwrap_or(path);
        let committed = self.committed(path);
        let place = if committed {
            match self.place(file) {
                Err(error) if error.is_vanished() => return Ok(None),
                place => place?,
            }
        } else if mapped.is_some() {
            self.installed(path, file)?
        } else {
            Place::Source(path.into())
        };
        let node = match &place {
            Place::Source(source) => self.sources.project(source)?,
            Place::Installed(file) => self.dependencies.project(file)?,
        };
        let Some(node) = node else {
            return Ok(None);
        };
        if matches!(place, Place::Source(_)) && (committed || node.identity == path) {
            return Ok(Some(self.source_name(node.identity)));
        }
        if let Some(name) = self.installed_name(&node.identity)? {
            return Ok(Some(name));
        }
        // A link of the repository gives no file outside it.
        Ok(match place {
            Place::Source(_) => Some(node.identity),
            Place::Installed(_) => mapped.is_some().then(|| path.into()),
        })
    }

    /// The path in the installation that a tracked file of `node_modules` takes.
    pub(crate) fn installed_path(&self, source: &Path) -> Option<PathBuf> {
        let logical = self.source_name(source.into());
        self.mapped(&logical).map(|(_, installed, _)| installed)
    }

    /// The logical name of a tracked file.
    fn source_name(&self, source: PathBuf) -> PathBuf {
        let name = source.strip_prefix(&self.root).ok();
        let name = name.map(|name| name.to_string_lossy().replace('\\', "/"));
        name.and_then(|name| source_paths::logical_source(&self.aliases, &name))
            .map_or(source, |name| self.root.join(name))
    }

    /// The logical name of a real path in the installation.
    fn installed_name(&self, identity: &Path) -> Result<Option<PathBuf>> {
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
            let mut roots = real.as_deref().into_iter().chain([root]);
            if let Some(below) = roots.find_map(|root| identity.strip_prefix(root).ok()) {
                let logical = logical.join(below);
                return Ok(Some(if self.source(&logical)?.is_some() {
                    self.reserved_name(&logical)
                } else {
                    logical
                }));
            }
        }
        Ok(None)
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
    fn reserved_name(&self, logical: &Path) -> PathBuf {
        let name = logical.strip_prefix(&self.root).unwrap_or(logical);
        self.root.join(INSTALLED_INPUT_PREFIX).join(name)
    }
}
