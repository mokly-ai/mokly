//! Select the file that a resolved path names, with esbuild's rules for extensions and folders.

use std::iter;
use std::path::{Path, PathBuf};

use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::delivery_record::physical_path;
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

/// What a path can name.
#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Names {
    /// The exact target of a package export.
    ExportTarget,
    /// A path with a slash or a dot segment at its end.
    Folder,
    FileOrFolder,
}

impl FileLookup<'_> {
    /// Select the file that `path` names, also without its extension. In a folder, its own
    /// manifest names the entry files, and its index files come after them. For an exact export
    /// target, `index.css` is the only file in a folder.
    pub(crate) fn select(&self, path: &str, names: Names) -> Option<Selected> {
        if names != Names::Folder
            && let Some(file) = self.first(self.named(path))
        {
            return Some(file);
        }
        if names == Names::ExportTarget {
            return self.exact(join(path, "index.css"));
        }
        let entries = self.entries(path);
        let entries = entries
            .iter()
            .flat_map(|entry| self.named(entry).chain(self.indexes(entry)));
        self.first(entries.chain(self.indexes(path)))
    }

    /// The `index.css` of a folder for settings that leave out `.css`. It counts only when no
    /// other path of the lookup names a file.
    pub(crate) fn last_choice(&self, path: &str) -> Option<Selected> {
        let mut extensions = self.settings.stylesheet_extensions();
        if extensions.any(|end| end == ".css") {
            return None;
        }
        let entries = self.entries(path);
        let folders = entries.iter().map(String::as_str).chain([path]);
        self.first(folders.map(|folder| join(folder, "index.css")))
    }

    /// The package whose layout could give a source for a path that gave no file.
    pub(crate) fn override_hint(&self, path: &str, names: Names) -> Option<String> {
        let (base, root) = self.workspace?;
        let entries = if names == Names::ExportTarget {
            Vec::new()
        } else {
            self.entries(path)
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

    /// The path of the physical file that `path` reaches.
    pub(crate) fn physical(&self, path: &str) -> String {
        physical_path(self.tree, self.repo_root, path)
    }

    /// Whether Mokly can read `path`, because no link outside `node_modules` is on it.
    pub(crate) fn confined(&self, path: &str) -> bool {
        confined_file(self.tree, self.repo_root, path).is_some()
    }

    /// The paths that the entry fields of a folder's own manifest name, in the lookup order.
    fn entries(&self, folder: &str) -> Vec<String> {
        let manifest = join(folder, "package.json");
        // The first check also records the manifest of an absent folder for watching.
        if !regular(self.tree, &self.repo_root.join(&manifest))
            || confined_file(self.tree, self.repo_root, &manifest).is_none()
        {
            return Vec::new();
        }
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
            .filter(|path| portable_below(folder, path))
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
        // The folder of a package is no file, also when its name ends in an extension.
        if self.workspace.is_some_and(|(base, _)| base == file) {
            return None;
        }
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

/// The node of a regular file in the repository or a dependency. No link of the repository
/// itself is on its path.
pub(crate) fn confined_file(tree: &dyn SourceTree, repo_root: &Path, path: &str) -> Option<Node> {
    let mut end = 0;
    let mut file = None;
    for part in path.split('/') {
        if matches!(part, "" | "." | "..") || part.contains(['\\', '\0']) {
            return None;
        }
        end += part.len();
        // A pushed part such as `a:b` would replace the whole path on Windows.
        let cursor = repo_root.join(&path[..end]);
        end += 1;
        let node = tree.project(&cursor).ok()??;
        if (node.lexical_kind == FileKind::Symlink
            && !cursor
                .components()
                .any(|part| part.as_os_str() == "node_modules"))
            || !node.identity.starts_with(repo_root)
        {
            return None;
        }
        file = Some(node);
    }
    file.filter(|node| node.kind == FileKind::File)
}

/// Whether the part of `path` that its folder does not give holds no character that Windows reads
/// as path syntax.
fn portable_below(folder: &str, path: &str) -> bool {
    let mut folder = folder.split('/');
    path.split('/')
        .skip_while(|part| folder.next() == Some(*part))
        .all(|part| !part.contains([':', '\0']))
}

/// The path of a file in a folder. The repository root is the empty folder.
pub(crate) fn join(folder: &str, name: &str) -> String {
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
