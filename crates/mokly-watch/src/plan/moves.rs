//! Folders and blocking files whose place changes, by themselves or with a folder above.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use crate::event::{Action, Event, Kind};

use super::Plan;

impl Plan {
    /// Watch the place of each of `files`, which block the way to a folder. No event there has an
    /// action of its own, because a write of the file repairs nothing.
    pub fn block(&mut self, files: &BTreeSet<PathBuf>) {
        for file in files {
            self.roots.insert(file.clone());
            self.root_index.insert(file.clone());
            self.waypoints.extend(file.ancestors().map(Path::to_owned));
        }
        self.blocked.extend(files.iter().cloned());
    }

    /// The blocking files that `event` can have replaced, by itself or with a folder above.
    pub fn replaced(&self, event: &Event) -> impl Iterator<Item = &Path> {
        let entry = matches!(event.kind, Kind::Directory | Kind::Membership);
        let blocked = self.blocked.iter().filter(move |_| entry);
        let top = event.path.clone();
        blocked
            .filter(move |file| file.starts_with(&top))
            .map(PathBuf::as_path)
    }

    /// The action of a folder that was made, removed, or renamed at a root or above one. It can be
    /// stronger than the one of `classify`, because the platform names only the highest folder of
    /// a move. A write of the folder changes no root.
    pub fn moved(&self, event: &Event) -> Option<Action> {
        matches!(event.kind, Kind::Directory | Kind::Membership)
            .then(|| self.movable.get(&event.path).copied())
            .flatten()
    }

    /// The deepest root at or above `path`, or `path` itself outside every root. The real folder of
    /// a rule link does not count, because the link can get a new target in each rebuild.
    pub fn root_of<'p>(&self, path: &'p Path) -> &'p Path {
        let mut folders = path.ancestors();
        folders
            .find(|path| self.roots.contains(*path) && !self.linked_roots.contains(*path))
            .unwrap_or(path)
    }

    /// Whether an event of `folder` matters only for the exact inputs below it, and `known` holds
    /// for each of them.
    pub fn only_leads_to(&self, folder: &Path, known: &dyn Fn(&Path) -> bool) -> bool {
        let mut inputs = self.exact.keys().filter(|path| path.starts_with(folder));
        let mut listed = self.resolution_directories.keys();
        !self.attends_root(folder)
            && !self.leads_to_template(folder)
            && !listed.any(|directory| directory.starts_with(folder))
            && inputs.all(|path| known(path))
    }
}
