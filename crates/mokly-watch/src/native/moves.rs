//! The watches of folders that moved.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use super::NativeObserver;

impl NativeObserver {
    /// The watched directories at or below `path`.
    pub(super) fn below(&self, path: &Path) -> BTreeSet<PathBuf> {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        let directories = state.iter().flat_map(|state| &state.directories);
        let below = directories.filter(|directory| directory.starts_with(path));
        below.cloned().collect()
    }

    /// Whether each watch belongs to a path and not to the directory there.
    pub(super) fn names_places(&self) -> bool {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state
            .as_ref()
            .is_some_and(|state| state.watcher.names_places())
    }

    /// Attach a new watch for each watched directory at or below `path` with the next plan or scan.
    pub(super) fn renew(&self, path: &Path) {
        let mut state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(state) = state.as_mut() {
            let moved = state.directories.iter();
            let moved = moved.filter(|directory| directory.starts_with(path));
            state.replaced.extend(moved.cloned());
        }
    }
}
