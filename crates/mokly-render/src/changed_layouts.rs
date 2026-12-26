//! Vite requests that change a workspace layout file after a lookup read it.
//!
//! The sidecar reports the state that the lookup read, so an edit during the request starts a
//! rebuild. A Vite plugin can write such a file in each request. So a file that also changed in
//! the last equal request takes its state at the end of the request, and no rebuild follows. The
//! list lives here and not in the sidecar, because each request can run in a new worker.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use mokly_sidecar::results;
use mokly_sidecar::vite_css::ViteCssOwner;

/// The digest of each file, or none for a file that is absent.
pub(crate) type Digests = BTreeMap<String, Option<String>>;

/// A request that a later build repeats.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum LayoutRequest {
    Bundle,
    Stylesheet {
        owner: Option<ViteCssOwner>,
        path: String,
    },
}

/// The layout files that changed during the last request of each kind.
#[derive(Default)]
pub(crate) struct ChangedLayouts {
    last: Mutex<BTreeMap<LayoutRequest, BTreeSet<String>>>,
}

impl ChangedLayouts {
    /// The files of `changed` that take their state at the end of the request. A side without a
    /// watch cannot build again, so all its files take that state.
    pub(crate) fn settled(
        &self,
        request: LayoutRequest,
        changed: Digests,
        watched: bool,
    ) -> Digests {
        if !watched {
            return changed;
        }
        let mut last = self.last.lock().unwrap_or_else(|error| error.into_inner());
        let before = last.remove(&request).unwrap_or_default();
        if !changed.is_empty() {
            last.insert(request, changed.keys().cloned().collect());
        }
        changed
            .into_iter()
            .filter(|(path, _)| before.contains(path))
            .collect()
    }

    /// Give a bundle result the settled digests, and keep only the other files in its
    /// `changed_layouts`. A reused result has no new lookup, and its inputs are current.
    pub(crate) fn settle_bundle(&self, result: &mut results::Bundle, watched: bool) {
        let changed = match &result.compiled.vite {
            Some(vite) => vite.changed_layouts.clone(),
            None => Digests::new(),
        };
        let current = if result.reused {
            Digests::new()
        } else {
            changed.clone()
        };
        let settled = self.settled(LayoutRequest::Bundle, current, watched);
        if changed.is_empty() {
            return;
        }
        let compiled = Arc::make_mut(&mut result.compiled);
        replace(&mut compiled.metadata_inputs, &settled);
        if let Some(vite) = &mut compiled.vite {
            vite.changed_layouts
                .retain(|path, _| !result.reused && !settled.contains_key(path));
            for graph in &mut vite.folder_graphs {
                replace(&mut graph.metadata_inputs, &settled);
            }
        }
    }
}

/// Replace the digest of each file that `inputs` holds.
pub(crate) fn replace(inputs: &mut Digests, settled: &Digests) {
    for (path, digest) in settled {
        if let Some(input) = inputs.get_mut(path) {
            input.clone_from(digest);
        }
    }
}

#[cfg(test)]
#[path = "_tests_/changed_layouts_tests.rs"]
mod changed_layouts_tests;
