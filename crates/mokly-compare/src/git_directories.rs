//! Native children and omitted file names from the commit's tree index.

use std::collections::BTreeMap;

use mokly_git::tree::Mode;
use mokly_source_interface::tree::{Child, FileKind, is_native_name};

use crate::sources::TreeIndex;

/// Metadata only grows within a commit. Rebuild the listings once per expansion.
#[derive(Default)]
pub(super) struct DirectoryIndex {
    entries: usize,
    children: BTreeMap<String, Vec<Child>>,
    omitted: Vec<OmittedFile>,
}

struct OmittedFile {
    path: String,
    /// Byte offset of the deepest omitted component, for listings below an ancestor.
    last_non_native: usize,
}

impl DirectoryIndex {
    /// List the children with names that can be joined to a native path.
    pub(super) fn children(&mut self, index: &TreeIndex, directory: &str) -> Vec<Child> {
        self.refresh(index);
        self.children.get(directory).cloned().unwrap_or_default()
    }

    /// List omitted regular files with a non-native component below this directory.
    pub(super) fn non_native_paths(&mut self, index: &TreeIndex, directory: &str) -> Vec<String> {
        self.refresh(index);
        if self.omitted.is_empty() {
            return Vec::new();
        }
        let prefix = if directory.is_empty() {
            String::new()
        } else {
            format!("{directory}/")
        };
        let start = self
            .omitted
            .partition_point(|file| file.path.as_str() < prefix.as_str());
        self.omitted[start..]
            .iter()
            .take_while(|file| file.path.starts_with(&prefix))
            .filter(|file| file.last_non_native >= prefix.len())
            .map(|file| file.path[prefix.len()..].to_owned())
            .collect()
    }

    fn refresh(&mut self, index: &TreeIndex) {
        if self.entries == index.entries.len() {
            return;
        }
        self.children.clear();
        let mut omitted_directories = BTreeMap::new();
        if cfg!(windows) {
            self.omitted.clear();
        }
        for entry in index.entries.values() {
            let path = entry.path.as_str();
            let (parent, name) = path.rsplit_once('/').unwrap_or(("", path));
            let native = !cfg!(windows) || is_native_name(name);
            if cfg!(windows) {
                let omission = if native {
                    omitted_directories.get(parent).copied()
                } else {
                    Some(path.len() - name.len())
                };
                if let Some(last_non_native) = omission {
                    if entry.mode == Mode::Directory {
                        omitted_directories.insert(path, last_non_native);
                    } else if entry.mode.regular() {
                        self.omitted.push(OmittedFile {
                            path: path.into(),
                            last_non_native,
                        });
                    }
                }
            }
            if native {
                self.children.entry(parent.into()).or_default().push(Child {
                    name: name.into(),
                    kind: kind(entry.mode),
                });
            }
        }
        self.entries = index.entries.len();
    }
}

/// Classify a Git entry without following links.
pub(super) fn kind(mode: Mode) -> FileKind {
    match mode {
        Mode::File | Mode::Executable => FileKind::File,
        Mode::Directory => FileKind::Directory,
        Mode::Symlink => FileKind::Symlink,
        Mode::Submodule => FileKind::Submodule,
    }
}
