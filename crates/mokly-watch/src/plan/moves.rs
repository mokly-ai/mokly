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
        let entry = event.moved || matches!(event.kind, Kind::Directory | Kind::Membership);
        let blocked = self.blocked.iter().filter(move |_| entry);
        let top = event.path.clone();
        blocked
            .filter(move |file| file.starts_with(&top))
            .map(PathBuf::as_path)
    }

    /// The action of a folder that was made, removed, or renamed at a root or above one. It can be
    /// stronger than the one of `classify`, because the platform names only the highest folder of
    /// a move. A new mode or time of the folder changes no root. When such a change follows the
    /// move, `classify` does not see the move, so this action then also covers a folder in a root.
    pub fn moved(&self, event: &Event) -> Option<Action> {
        if !event.moved && !matches!(event.kind, Kind::Directory | Kind::Membership) {
            return None;
        }
        let action = self.movable.get(&event.path).copied();
        let folder = Event::new(event.path.clone(), Kind::Directory);
        action.max(event.moved.then(|| self.classify(&folder)).flatten())
    }

    /// The deepest root at or above `path`, or `path` itself outside every root.
    pub fn root_of<'p>(&self, path: &'p Path) -> &'p Path {
        let mut folders = path.ancestors();
        folders
            .find(|path| self.roots.contains(*path))
            .unwrap_or(path)
    }
}
