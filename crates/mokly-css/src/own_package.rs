//! Find the package that holds a stylesheet, for an import of that package by its own name.

use std::path::Path;

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::file_lookup::join;
use crate::lookup_roots;
use crate::package::{Json, Package};
use crate::resolution::Resolution;
use crate::workspace_tsconfig;

/// The manifests and TypeScript configurations above the stylesheets of one tree.
pub(crate) struct OwnPackage<'a> {
    pub(crate) tree: &'a dyn SourceTree,
    pub(crate) repo_root: &'a Path,
    pub(crate) settings: &'a Resolution,
}

/// The package that can decide an import of its own name.
pub(crate) struct Owner {
    pub(crate) folder: String,
    pub(crate) exports: Json,
    /// Whether esbuild can find another file first, through a TypeScript configuration.
    pub(crate) mapped: bool,
}

impl OwnPackage<'_> {
    /// The package that holds `importer`, when it is `name` and has `exports`. As in esbuild,
    /// only the nearest manifest above the real path of a stylesheet counts, and an aliased
    /// import starts from the configuration folder as written.
    pub(crate) fn owner(&self, importer: &str, aliased: bool, name: &str) -> Option<Owner> {
        let file = if aliased {
            importer.to_owned()
        } else {
            let file = self.tree.physical(&self.repo_root.join(importer)).ok()??;
            let file = file.strip_prefix(self.repo_root).ok()?;
            file.to_string_lossy().replace('\\', "/")
        };
        let folders = lookup_roots::enclosing(&file, self.settings);
        let folder = self.nearest(&folders)?;
        let manifest = self.repo_root.join(join(folder, "package.json"));
        let package = Package::parse(&self.tree.read(&manifest).ok()?)?;
        if package.name().as_deref() != Some(name) {
            return None;
        }
        Some(Owner {
            folder: folder.clone(),
            exports: package.exports()?,
            mapped: self.mapped(&folders),
        })
    }

    /// The nearest folder with a manifest. A linked manifest also ends the search, because the
    /// manifests above it do not apply to the stylesheet.
    fn nearest<'a>(&self, folders: &'a [String]) -> Option<&'a String> {
        for folder in folders {
            if self.present(folder, "package.json")? {
                return Some(folder);
            }
        }
        None
    }

    /// Whether the nearest TypeScript configuration outside `node_modules` can map an import.
    fn mapped(&self, folders: &[String]) -> bool {
        folders
            .iter()
            .filter(|folder| !folder.split('/').any(|name| name == "node_modules"))
            .flat_map(|folder| ["tsconfig.json", "jsconfig.json"].map(|name| (folder, name)))
            .find(|(folder, name)| self.present(folder, name).unwrap_or(true))
            .is_some_and(|(folder, name)| {
                let file = self.repo_root.join(join(folder, name));
                self.tree
                    .read(&file)
                    .map_or(true, |bytes| workspace_tsconfig::maps_imports(&bytes))
            })
    }

    fn present(&self, folder: &str, name: &str) -> Option<bool> {
        let file = self.repo_root.join(join(folder, name));
        let node = self.tree.project(&file).ok()?;
        Some(node.is_some_and(|node| matches!(node.kind, FileKind::File | FileKind::Symlink)))
    }
}
