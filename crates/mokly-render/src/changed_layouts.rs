//! Vite requests that change a file after Vite or a plugin read it, such as a workspace layout.
//!
//! The sidecar reports the state that the request read, so an edit during the request starts a
//! rebuild in a new worker. A Vite plugin can write such a file in each request. So a file that
//! also changed in the last equal request, or in the last two of another request, takes its state
//! at the end of the request, and no rebuild follows. The list lives here and not in the sidecar,
//! because each request can run in a new worker. Each request carries the files that can change
//! again, so the sidecar keeps its worker after such a write. It also carries the state that the
//! last repeated write left, so a second worker with an earlier state keeps running too. The
//! stored result of a stylesheet that writes the file itself takes that state in the same way.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};

use mokly_sidecar::methods::ExpectedWrites;
use mokly_sidecar::results;
use mokly_sidecar::vite_css::ViteCssOwner;
use mokly_source_interface::read_states::ReadStates;
use mokly_source_interface::tree::SourceTree;

use crate::error::RenderError;
use crate::runtime::Runtime;
use crate::side::SideInputs;
use crate::source_paths::INSTALLED_INPUT_PREFIX;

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

/// The files that changed during the last request of each kind, and whether that change was
/// expected.
type Last = BTreeMap<LayoutRequest, BTreeMap<String, bool>>;

#[derive(Default)]
struct Memory {
    last: Last,
    /// The states of each file whose last change was expected, in order: the state that the first
    /// of these writes replaced, and the state that each write left.
    writes: BTreeMap<String, Vec<Option<String>>>,
}

#[derive(Default)]
pub(crate) struct ChangedLayouts {
    memory: Mutex<Memory>,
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
    /// The files that a plugin can write again during `request`.
    pub(crate) fn expected(&self, request: &LayoutRequest) -> ExpectedWrites {
        let memory = self.memory();
        let files = expected(&memory.last, request);
        let writes = memory.writes.iter();
        let writes = writes.filter(|(path, _)| files.contains(*path));
        ExpectedWrites {
            states: writes
                .filter_map(|(path, states)| Some((path.clone(), states.last()?.clone())))
                .collect(),
            files: files.into_iter().collect(),
        }
    }

    /// The last state of `path` when only expected writes changed it after `state`.
    pub(crate) fn last_state(&self, path: &str, state: &Option<String>) -> Option<Option<String>> {
        let memory = self.memory();
        let states = memory.writes.get(path)?;
        states.contains(state).then(|| states.last().cloned())?
    }

    /// Whether only expected writes changed `path` from the state `before` to the state `after`.
    pub(crate) fn rewrote(
        &self,
        path: &str,
        before: &Option<String>,
        after: &Option<String>,
    ) -> bool {
        let memory = self.memory();
        let states = memory.writes.get(path).into_iter().flatten();
        let mut later = states.skip_while(|state| *state != before).skip(1);
        later.any(|state| state == after)
    }

    /// The files of `changed` that `request` was expected to change. `read` gives the states that
    /// the request read.
    fn repeated(&self, request: LayoutRequest, changed: &Digests, read: &Digests) -> Digests {
        let mut memory = self.memory();
        let before = expected(&memory.last, &request);
        memory.last.remove(&request);
        if !changed.is_empty() {
            let changed = changed.keys().cloned();
            let changed = changed.map(|path| (path.clone(), before.contains(&path)));
            memory.last.insert(request, changed.collect());
        }
        let mut repeated = changed.clone();
        repeated.retain(|path, _| before.contains(path));
        for path in changed.keys() {
            let last = memory.writes.remove(path);
            if let Some(end) = repeated.get(path) {
                let read = read.get(path);
                let last = last.filter(|states| states.last() == read);
                let mut states = last.unwrap_or_else(|| read.into_iter().cloned().collect());
                states.retain(|state| state != end);
                states.push(end.clone());
                memory.writes.insert(path.clone(), states);
            }
        }
        repeated
    }

    fn memory(&self) -> MutexGuard<'_, Memory> {
        self.memory
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }
}

/// The files that the last equal request changed, and those that another request changed twice in
/// a row. Two stylesheets can write one file, and each would otherwise start a new worker.
fn expected(last: &Last, request: &LayoutRequest) -> BTreeSet<String> {
    last.iter()
        .flat_map(|(other, changed)| {
            changed
                .iter()
                .filter(move |(_, repeated)| other == request || **repeated)
        })
        .map(|(path, _)| path.clone())
        .collect()
}

/// Remember the files that a failed request changed. The watch ignores the write of each one that
/// the request was expected to change, because it would start the same failure again.
pub(crate) fn settle_failure(
    runtime: &Runtime,
    request: LayoutRequest,
    error: &RenderError,
    side: &SideInputs,
    root: &Path,
) {
    let (Some(layouts), Some(changed)) = (&runtime.changed_layouts, error.sidecar_changes()) else {
        return;
    };
    let repeated = layouts.repeated(request, changed, &Digests::new());
    let Some(states) = &runtime.read_states else {
        return;
    };
    let sources = runtime.inventory_tree.as_ref();
    for (path, digest) in &repeated {
        let name = path.strip_prefix(INSTALLED_INPUT_PREFIX).unwrap_or(path);
        for place in side
            .watch_candidates(name, sources, root)
            .unwrap_or_default()
        {
            expect(states, sources, &place.path, digest.as_deref());
        }
    }
}

/// The watch can report the written path or the real path of a file.
fn expect(states: &ReadStates, sources: &dyn SourceTree, file: &Path, digest: Option<&str>) {
    let node = sources.project(file).ok().flatten();
    let written = || match &node {
        Some(node) => sources.digest_unretained(&node.identity).ok().as_deref() == digest,
        None => digest.is_none(),
    };
    states.expect(file, written);
    if let Some(node) = &node {
        states.expect(&node.identity, written);
    }
}

/// The files of `changed` that take their state at the end of the request: each one without
/// `layouts`, because no rebuild follows.
fn settled(
    layouts: Option<&ChangedLayouts>,
    request: LayoutRequest,
    changed: &Digests,
    read: &Digests,
) -> Digests {
    match layouts {
        Some(layouts) => layouts.repeated(request, changed, read),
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
    let settled = settled(
        layouts,
        request,
        &result.changed_layouts,
        &result.metadata_inputs,
    );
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
    let mut settled = if result.reused {
        // The plugins did not run, so this request does not tell what they write.
        Digests::new()
    } else {
        let read = &result.compiled.metadata_inputs;
        settled(layouts, LayoutRequest::Bundle, &changed, read)
    };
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

#[cfg(test)]
#[path = "_tests_/changed_layouts_failure_tests.rs"]
mod changed_layouts_failure_tests;
