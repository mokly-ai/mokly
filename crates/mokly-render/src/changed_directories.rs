//! The lookup directories that changed during the last Vite request of each kind.
//!
//! A plugin can write a new file into a lookup directory in each compile. The first such change
//! starts a rebuild, because the new file can win a lookup. When the last equal request also
//! changed the directory, the sidecar reports its names at the end, and no rebuild follows. The
//! memory lives here and not in the sidecar, because each request can run in another worker.

use std::collections::BTreeMap;
use std::sync::{Mutex, MutexGuard};

use crate::changed_layouts::LayoutRequest;

/// Each directory by its logical name, and whether a file that can win a lookup appeared there.
pub(crate) type Changes = BTreeMap<String, bool>;

#[derive(Default)]
pub(crate) struct ChangedDirectories {
    last: Mutex<BTreeMap<LayoutRequest, Changes>>,
}

impl ChangedDirectories {
    /// The directories that the last request equal to `request` changed.
    pub(crate) fn last(&self, request: &LayoutRequest) -> Changes {
        self.memory().get(request).cloned().unwrap_or_default()
    }

    /// Replace the directories of the last equal request with those that `request` changed.
    pub(crate) fn record(&self, request: &LayoutRequest, changed: &Changes) {
        let mut memory = self.memory();
        if changed.is_empty() {
            memory.remove(request);
        } else {
            memory.insert(request.clone(), changed.clone());
        }
    }

    fn memory(&self) -> MutexGuard<'_, BTreeMap<LayoutRequest, Changes>> {
        self.last.lock().unwrap_or_else(|error| error.into_inner())
    }
}
