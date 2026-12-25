//! Read configuration files of one side by their authored paths, also below `node_modules`.

use std::path::{Component, Path, PathBuf};

use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::lookup_roots;
use crate::resolution::Resolution;
use crate::workspace_sources::{regular_file, repository_path};

/// The selected tree of one side, addressed by authored repository paths.
#[derive(Clone, Copy)]
pub(crate) struct SideFiles<'a> {
    pub(crate) tree: &'a dyn SourceTree,
    pub(crate) repo: &'a Path,
    pub(crate) settings: &'a Resolution,
}

/// A present file, with the canonical folder that its relative values start from.
pub(crate) struct SideFile {
    pub(crate) directory: PathBuf,
    name: PathBuf,
}

impl SideFiles<'_> {
    /// Find a regular file of the sources or of the selected installation.
    pub(crate) fn find(&self, file: &Path) -> Option<SideFile> {
        let file = self.mapped(file)?;
        if repository_path(self.repo, &file) {
            return self.source(&file);
        }
        let folder = package_folder(&file)?;
        if folder != file
            && let Some(node) = self.tree.project(&self.logical(&folder)?).ok()?
            && node.kind == FileKind::Directory
            && repository_path(self.repo, &node.identity)
        {
            return self.source(&node.identity.join(file.strip_prefix(&folder).ok()?));
        }
        let name = self.logical(&file)?;
        let node = self.tree.project(&name).ok()??;
        if repository_path(self.repo, &node.identity) {
            return self.source(&node.identity);
        }
        if node.kind != FileKind::File {
            return None;
        }
        let physical = self.tree.physical(&name).ok()??;
        let directory = self.renamed(physical.parent()?, lookup_roots::authored)?;
        Some(SideFile { directory, name })
    }

    pub(crate) fn text(&self, file: &SideFile) -> Option<String> {
        let text = String::from_utf8(self.tree.read(&file.name).ok()?).ok()?;
        Some(text.trim_start_matches('\u{feff}').into())
    }

    fn source(&self, file: &Path) -> Option<SideFile> {
        let name = regular_file(self.tree, self.repo, file)?;
        let directory = name.parent()?.into();
        Some(SideFile { directory, name })
    }

    /// The path on this side of an absolute path in a repository folder that it replaces.
    fn mapped(&self, file: &Path) -> Option<PathBuf> {
        if file.starts_with(self.repo) {
            return Some(file.into());
        }
        self.settings
            .repository_roots
            .iter()
            .find_map(|root| file.strip_prefix(root).ok())
            .map(|relative| self.repo.join(relative))
    }

    fn logical(&self, file: &Path) -> Option<PathBuf> {
        self.renamed(file, lookup_roots::logical)
    }

    fn renamed(&self, file: &Path, name: fn(&str, &Resolution) -> String) -> Option<PathBuf> {
        let relative = file.strip_prefix(self.repo).ok()?;
        let relative = relative.to_string_lossy().replace('\\', "/");
        Some(self.repo.join(name(&relative, self.settings)))
    }
}

/// The folder of the innermost package on a path below `node_modules`.
fn package_folder(file: &Path) -> Option<PathBuf> {
    let parts: Vec<_> = file.iter().collect();
    let name = parts.iter().rposition(|part| *part == "node_modules")? + 1;
    let scoped = parts.get(name)?.to_string_lossy().starts_with('@');
    let end = (name + if scoped { 2 } else { 1 }).min(parts.len());
    Some(parts[..end].iter().collect())
}

/// Join a written value to a folder and remove its dot segments as text.
pub(crate) fn joined(directory: &Path, value: &str) -> PathBuf {
    let mut path = PathBuf::new();
    for component in directory.join(value).components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                path.pop();
            }
            component => path.push(component),
        }
    }
    path
}
