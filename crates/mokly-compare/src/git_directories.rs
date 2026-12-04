//! Native children and omitted file names from the commit's tree index.

use std::collections::BTreeMap;

use mokly_git::tree::Mode;
use mokly_source_interface::tree::{Child, FileKind, is_native_name};

use crate::sources::TreeIndex;

/// Metadata only grows within a commit. Rebuild child lists once per expansion.
#[derive(Default)]
pub(super) struct DirectoryIndex {
    entries: usize,
    children: BTreeMap<String, Vec<Child>>,
}

impl DirectoryIndex {
    /// List the children with names that can be joined to a native path.
    pub(super) fn children(&mut self, index: &TreeIndex, directory: &str) -> Vec<Child> {
        if self.entries != index.entries.len() {
            self.children.clear();
            for entry in index.entries.values() {
                let path = entry.path.as_str();
                let (parent, name) = path.rsplit_once('/').unwrap_or(("", path));
                if cfg!(windows) && !is_native_name(name) {
                    continue;
                }
                self.children.entry(parent.into()).or_default().push(Child {
                    name: name.into(),
                    kind: kind(entry.mode),
                });
            }
            self.entries = index.entries.len();
        }
        self.children.get(directory).cloned().unwrap_or_default()
    }
}

/// List regular descendants with a part that the host path parser changes.
pub(super) fn non_native_paths(index: &TreeIndex, directory: &str) -> Vec<String> {
    if !cfg!(windows) {
        return Vec::new();
    }
    let prefix = if directory.is_empty() {
        String::new()
    } else {
        format!("{directory}/")
    };
    index
        .entries
        .values()
        .filter(|entry| entry.mode.regular())
        .filter_map(|entry| entry.path.as_str().strip_prefix(&prefix))
        .filter(|path| path.split('/').any(|part| !is_native_name(part)))
        .map(str::to_owned)
        .collect()
}

/// Classify a Git entry without following links.
pub(super) fn kind(mode: Mode) -> FileKind {
    match mode {
        Mode::File | Mode::Executable => FileKind::File,
        Mode::Directory => FileKind::Directory,
        Mode::Symlink => FileKind::Symlink,
        Mode::Submodule => FileKind::Other,
    }
}
