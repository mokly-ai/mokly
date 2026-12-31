//! The folders whose entries changed during a load of a Storybook `main.*` that started a process or
//! a thread. Such a load cannot name a path that came and went.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use mokly_sidecar::storybook::{FolderEntries, MainLoad};

use crate::serve_main_limits::Count;
use crate::serve_watch_files::Observers;

/// The folders of the last loads.
#[derive(Default)]
pub(super) struct Entries {
    folders: BTreeMap<PathBuf, Folder>,
}

#[derive(Default)]
struct Folder {
    /// When an entry last changed, in nanoseconds since 1970, as the last load left it.
    left: String,
    /// Something else than a load changed an entry before a load of the last preparation. The path
    /// of that change can be gone too.
    changed: bool,
    count: Count,
}

impl Entries {
    /// A preparation begins, which is the first one of its rebuild when `first` is true.
    pub(super) fn begin(&mut self, first: bool) {
        for folder in self.folders.values_mut() {
            folder.changed = false;
            folder.count.begin(first);
        }
    }

    /// Keep what `load` left below `root`.
    pub(super) fn left(&mut self, root: &Path, load: &MainLoad) {
        for (name, FolderEntries { found, left }) in &load.entries {
            let folder = self.folders.entry(root.join(name)).or_default();
            if found.as_ref().is_some_and(|found| *found != folder.left) {
                folder.changed = true;
                folder.count.add();
            }
            folder.left.clone_from(left);
        }
    }

    /// Whether `path` came and went during the last load, because nothing is there and no entry of
    /// its nearest folder changed since. The value tells whether the next rebuild starts for it.
    pub(super) fn temporary(&self, path: &Path, files: &dyn Observers) -> Option<bool> {
        if self.folders.is_empty() {
            return None;
        }
        let mut above = path.ancestors().zip(path.ancestors().skip(1));
        let (child, folder) = above.find(|(_, folder)| files.entry(folder).folder)?;
        let last = self.folders.get(folder)?;
        let gone = files.link(child).is_none() && files.entry(child) == Default::default();
        let time = files.renamed(child)?;
        let time = time.duration_since(SystemTime::UNIX_EPOCH).ok()?;
        // A file system that keeps whole seconds can hide a later change.
        let exact = time.subsec_nanos() > 0;
        let own = gone && exact && time.as_nanos().to_string() == last.left;
        own.then(|| last.changed && !last.count.limited())
    }

    /// An edit at `path` starts the count of its folder again, and ends the record of each folder at
    /// or below it.
    pub(super) fn edited(&mut self, path: &Path) {
        let folder = path.parent();
        if let Some(folder) = folder.and_then(|folder| self.folders.get_mut(folder)) {
            folder.count.restart();
        }
        self.folders.retain(|folder, _| !folder.starts_with(path));
    }

    pub(super) fn all(&mut self) -> impl Iterator<Item = (&PathBuf, &mut Count)> {
        let folders = self.folders.iter_mut();
        folders.map(|(path, folder)| (path, &mut folder.count))
    }
}
