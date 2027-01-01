//! The layout files that a failed Vite request changed, for the watch of Serve.

use std::path::Path;

use mokly_source_interface::read_states::ReadStates;
use mokly_source_interface::tree::SourceTree;

use crate::changed_layouts::{Digests, LayoutRequest};
use crate::error::RenderError;
use crate::runtime::Runtime;
use crate::side::SideInputs;
use crate::source_paths::INSTALLED_INPUT_PREFIX;

/// Remember the files that a failed request changed. The watch ignores the write of each one that
/// the request was expected to change, because it would start the same failure again.
pub(crate) fn settle_failure(
    runtime: &Runtime,
    request: LayoutRequest,
    error: &RenderError,
    side: &SideInputs,
    root: &Path,
) {
    let Some(layouts) = &runtime.changed_layouts else {
        return;
    };
    // `bundle_failure` does this for a bundle, whose evaluation can also fail.
    if request != LayoutRequest::Bundle {
        layouts.directories.forget(&request);
    }
    let Some(changed) = error.sidecar_changes() else {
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

#[cfg(test)]
#[path = "_tests_/changed_layouts_failure_tests.rs"]
mod changed_layouts_failure_tests;
