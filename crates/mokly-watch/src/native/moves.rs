//! The watches of folders that moved.

use std::path::Path;

use super::NativeObserver;

impl NativeObserver {
    /// Whether a watched directory was at or below `path`.
    pub(super) fn watches(&self, path: &Path) -> bool {
        let state = self.state.lock().unwrap_or_else(|error| error.into_inner());
        state.as_ref().is_some_and(|state| {
            let mut directories = state.directories.iter();
            directories.any(|directory| directory.starts_with(path))
        })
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
