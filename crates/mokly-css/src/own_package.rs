//! Find the package that holds a stylesheet, for an import of that package by its own name.

use std::path::{Path, PathBuf};

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::file_lookup::join;
use crate::lookup_roots;
use crate::package::Package;
use crate::resolution::Resolution;

/// The manifests above the stylesheets of one tree.
pub(crate) struct OwnPackage<'a> {
    pub(crate) tree: &'a dyn SourceTree,
    pub(crate) repo_root: &'a Path,
    pub(crate) settings: &'a Resolution,
}

impl OwnPackage<'_> {
    /// The folder of the package that holds `importer`, when it is `name` and has `exports`. As
    /// in esbuild, only the nearest manifest above the real path of a stylesheet counts, and an
    /// aliased import starts from the configuration folder as written.
    pub(crate) fn folder(&self, importer: &str, aliased: bool, name: &str) -> Option<String> {
        let mut folder = self.nearest(importer)?;
        if !aliased && let Some(file) = self.moved(&folder, importer) {
            let file = file.strip_prefix(self.repo_root).ok()?;
            folder = self.nearest(&file.to_string_lossy().replace('\\', "/"))?;
        }
        let manifest = self.repo_root.join(join(&folder, "package.json"));
        let package = Package::parse(&self.tree.read(&manifest).ok()?)?;
        (package.name().as_deref() == Some(name) && package.exports().is_some()).then_some(folder)
    }

    /// The nearest folder with a manifest. A linked manifest also ends the search, because the
    /// manifests above it do not apply to the stylesheet.
    fn nearest(&self, file: &str) -> Option<String> {
        for folder in lookup_roots::enclosing(file, self.settings) {
            let manifest = self.repo_root.join(join(&folder, "package.json"));
            let node = self.tree.project(&manifest).ok()?;
            if node.is_some_and(|node| matches!(node.kind, FileKind::File | FileKind::Symlink)) {
                return Some(folder);
            }
        }
        None
    }

    /// The real path of a file that a link below `folder` reaches.
    fn moved(&self, folder: &str, file: &str) -> Option<PathBuf> {
        let below = Path::new(file).strip_prefix(folder).ok()?;
        let real = self.physical(file)?;
        (self.physical(folder)?.join(below) != real).then_some(real)
    }

    fn physical(&self, path: &str) -> Option<PathBuf> {
        if path.is_empty() {
            return Some(self.repo_root.into());
        }
        self.tree.physical(&self.repo_root.join(path)).ok()?
    }
}
