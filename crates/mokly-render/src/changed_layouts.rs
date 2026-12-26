//! Vite requests that change a workspace layout file after a lookup read it, or a file whose
//! text a stylesheet hook takes with `transformRequest`. "Layout file" names both here.
//!
//! The sidecar reports the state that the lookup read, so an edit during the request starts a
//! rebuild. A Vite plugin can write such a file in each request. So a file that also changed in
//! the last equal request takes its state at the end of the request, and no rebuild follows. The
//! list lives here and not in the sidecar, because each request can run in a new worker.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use mokly_sidecar::results;
use mokly_sidecar::vite_css::ViteCssOwner;

use crate::runtime::Runtime;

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

impl Runtime {
    /// Let a layout edit during a Vite request start a rebuild. Without this, no build follows
    /// the request, so each layout file takes its state at the end.
    pub fn with_layout_rebuilds(mut self) -> Self {
        self.changed_layouts.get_or_insert_default();
        self
    }
}

impl ChangedLayouts {
    /// The files of `changed` that the last equal request also changed.
    fn repeated(&self, request: LayoutRequest, changed: &Digests) -> Digests {
        let mut last = self.last.lock().unwrap_or_else(|error| error.into_inner());
        let before = last.remove(&request).unwrap_or_default();
        if !changed.is_empty() {
            last.insert(request, changed.keys().cloned().collect());
        }
        let repeated = changed.iter().filter(|(path, _)| before.contains(*path));
        repeated
            .map(|(path, digest)| (path.clone(), digest.clone()))
            .collect()
    }
}

/// The files of `changed` that take their state at the end of the request: each one without
/// `layouts`, because no rebuild follows.
fn settled(layouts: Option<&ChangedLayouts>, request: LayoutRequest, changed: &Digests) -> Digests {
    match layouts {
        Some(layouts) => layouts.repeated(request, changed),
        None => changed.clone(),
    }
}

/// Give a stylesheet result the settled digests. Without rebuilds the reply is empty. It gives
/// the digest to compare with the disk for each changed file, and the files that start a rebuild.
pub(crate) fn settle_stylesheet(
    layouts: Option<&ChangedLayouts>,
    request: LayoutRequest,
    result: &mut results::ViteCss,
) -> (Digests, Vec<String>) {
    let settled = settled(layouts, request, &result.changed_layouts);
    replace(&mut result.metadata_inputs, &settled);
    let mut changed = std::mem::take(&mut result.changed_layouts);
    if layouts.is_none() {
        changed.clear();
    }
    changed.retain(|path, digest| match result.metadata_inputs.get(path) {
        Some(input) => {
            digest.clone_from(input);
            true
        }
        None => false,
    });
    let paths = changed.keys();
    let replaced = paths.filter(|path| !settled.contains_key(*path));
    let replaced = replaced.cloned().collect();
    (changed, replaced)
}

/// Give a bundle result the settled digests, and keep only the files that start a rebuild in its
/// `changed_layouts`. A folder graph can read a layout file as another input. It keeps that
/// digest, and a later state of the file then starts a rebuild. A reused result has no new
/// lookup, and its inputs are current.
pub(crate) fn settle_bundle(layouts: Option<&ChangedLayouts>, result: &mut results::Bundle) {
    let changed = match &result.compiled.vite {
        Some(vite) => vite.changed_layouts.clone(),
        None => Digests::new(),
    };
    let current = if result.reused {
        Digests::new()
    } else {
        changed.clone()
    };
    let mut settled = settled(layouts, LayoutRequest::Bundle, &current);
    if changed.is_empty() {
        return;
    }
    let compiled = Arc::make_mut(&mut result.compiled);
    let Some(vite) = &mut compiled.vite else {
        return;
    };
    for graph in &mut vite.folder_graphs {
        for path in &graph.changed_layouts {
            if let Some(digest) = settled.get(path) {
                graph.metadata_inputs.insert(path.clone(), digest.clone());
            }
        }
    }
    settled.retain(|path, end| {
        let mut graphs = vite.folder_graphs.iter();
        graphs.all(|graph| {
            graph
                .metadata_inputs
                .get(path)
                .is_none_or(|read| read == end)
        })
    });
    vite.changed_layouts
        .retain(|path, _| !result.reused && !settled.contains_key(path));
    replace(&mut compiled.metadata_inputs, &settled);
}

/// Replace the digest of each file that `inputs` holds.
fn replace(inputs: &mut Digests, settled: &Digests) {
    for (path, digest) in settled {
        if let Some(input) = inputs.get_mut(path) {
            input.clone_from(digest);
        }
    }
}

#[cfg(test)]
#[path = "_tests_/changed_layouts_tests.rs"]
mod changed_layouts_tests;
