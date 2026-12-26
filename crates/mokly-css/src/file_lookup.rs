//! Select the file that a resolved path names, with esbuild's rules for extensions and folders.

use std::iter;
use std::path::{Path, PathBuf};

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::package::Package;
use crate::resolution::Resolution;
use crate::{paths, workspace_sources};

/// A resolved logical path, and whether the workspace source rule selected it.
pub(crate) struct Selected {
    pub(crate) path: String,
    pub(crate) source: bool,
}

/// The files of one tree, for paths in the repository or in one package.
pub(crate) struct FileLookup<'a> {
    pub(crate) tree: &'a dyn SourceTree,
    pub(crate) repo_root: &'a Path,
    pub(crate) settings: &'a Resolution,
    /// The logical folder of a workspace package, and its repository folder.
    pub(crate) workspace: Option<(&'a str, &'a Path)>,
}

impl FileLookup<'_> {
    /// Select the file that `path` names, also without its extension. With `folders`, `path` can
    /// name a folder: its own manifest names the entry files, and its index files come after
    /// them. When no path gives a file, `index.css` still counts for an exact export target and
    /// for settings that leave out `.css`.
    pub(crate) fn select(&self, path: &str, folders: bool) -> Option<Selected> {
        if let Some(file) = self.first(self.named(path)) {
            return Some(file);
        }
        let entries = if folders {
            self.entries(path)
        } else {
            Vec::new()
        };
        let inside = entries
            .iter()
            .flat_map(|entry| self.named(entry).chain(self.indexes(entry)))
            .chain(self.indexes(path).filter(|_| folders));
        if let Some(file) = self.first(inside) {
            return Some(file);
        }
        if folders
            && self
                .settings
                .stylesheet_extensions()
                .any(|end| end == ".css")
        {
            return None;
        }
        let folders = entries.iter().map(String::as_str).chain([path]);
        self.first(folders.map(|folder| join(folder, "index.css")))
    }

    /// The package whose layout could give a source for a path that gave no file.
    pub(crate) fn override_hint(&self, path: &str, folders: bool) -> Option<String> {
        let (base, root) = self.workspace?;
        let entries = if folders {
            self.entries(path)
        } else {
            Vec::new()
        };
        entries
            .iter()
            .map(String::as_str)
            .chain([path])
            .find_map(|path| {
                let relative = Path::new(path).strip_prefix(base).ok()?;
                if relative.as_os_str().is_empty() {
                    return None;
                }
                let target = root.join(relative);
                workspace_sources::override_hint(self.tree, self.repo_root, &target, self.settings)
            })
    }

    /// The paths that the entry fields of a folder's own manifest name, in the lookup order.
    fn entries(&self, folder: &str) -> Vec<String> {
        let manifest = join(folder, "package.json");
        let file = self
            .workspace_target(&manifest)
            .unwrap_or_else(|| self.repo_root.join(&manifest));
        let package = self.tree.read(&file).ok();
        let Some(package) = package.and_then(|bytes| Package::parse(&bytes)) else {
            return Vec::new();
        };
        package
            .mains(self.settings)
            .iter()
            .filter_map(|entry| paths::inside(folder, entry))
            .filter(|path| !path.contains(['\\', ':', '\0']))
            .collect()
    }

    fn named<'p>(&'p self, path: &'p str) -> impl Iterator<Item = String> + 'p {
        let extensions = self.settings.stylesheet_extensions();
        iter::once(path.into()).chain(extensions.map(move |end| format!("{path}{end}")))
    }

    fn indexes<'p>(&'p self, folder: &'p str) -> impl Iterator<Item = String> + 'p {
        let extensions = self.settings.stylesheet_extensions();
        extensions.map(move |end| join(folder, &format!("index{end}")))
    }

    fn first(&self, files: impl IntoIterator<Item = String>) -> Option<Selected> {
        files.into_iter().find_map(|file| self.exact(file))
    }

    fn exact(&self, file: String) -> Option<Selected> {
        let Some(target) = self.workspace_target(&file) else {
            return regular(self.tree, &self.repo_root.join(&file)).then_some(Selected {
                path: file,
                source: false,
            });
        };
        self.workspace_file(file, &target)
    }

    fn workspace_target(&self, file: &str) -> Option<PathBuf> {
        let (base, root) = self.workspace?;
        Some(root.join(Path::new(file).strip_prefix(base).ok()?))
    }

    fn workspace_file(&self, file: String, target: &Path) -> Option<Selected> {
        let (tree, root) = (self.tree, self.repo_root);
        if let Some(source) = workspace_sources::source(tree, root, target, self.settings) {
            return Some(Selected {
                path: logical(root, &source)?,
                source: true,
            });
        }
        let kept = workspace_sources::regular_file(tree, root, target)?;
        let path = if tree
            .project(&root.join(&file))
            .ok()
            .flatten()
            .is_some_and(|node| node.kind == FileKind::File && node.identity == kept)
        {
            file
        } else {
            logical(root, target)?
        };
        Some(Selected {
            path,
            source: false,
        })
    }
}

/// The path of a file in a folder. The repository root is the empty folder.
fn join(folder: &str, name: &str) -> String {
    if folder.is_empty() {
        name.into()
    } else {
        format!("{folder}/{name}")
    }
}

fn logical(root: &Path, file: &Path) -> Option<String> {
    let path = file.strip_prefix(root).ok()?;
    Some(path.to_string_lossy().replace('\\', "/"))
}

fn regular(tree: &dyn SourceTree, path: &Path) -> bool {
    matches!(tree.project(path), Ok(Some(node)) if node.kind == FileKind::File)
}
