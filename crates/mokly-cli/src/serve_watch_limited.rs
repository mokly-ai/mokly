//! The places without a file that a build can fill again and again. Serve follows each one as a way with
//! a limit, and not as an input, because each change of an input starts a rebuild.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use mokly_cli::serve::PreparedServe;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_source_interface::read_states::ReadStates;
use mokly_watch::plan::{Limit, Plan, TemplateWays};

use crate::serve_watch_files::Observers;
use crate::serve_watch_plan::PlanInputs;
use crate::serve_watch_state::State;
use crate::serve_watch_ways::{present, route};

/// Follow the limited places of the good build of `prepared`.
pub(super) fn follow(inputs: &mut PlanInputs<'_>, prepared: &PreparedServe, files: &dyn Observers) {
    let Some(reads) = prepared.read_states.as_deref() else {
        return;
    };
    let places = reads.limited();
    if places.is_empty() {
        return;
    }
    let repository = &prepared.config.repo_root;
    leave(&mut inputs.stylesheet_resolution.files, &places, repository);
    if let Some(resolution) = &mut inputs.resolution {
        leave(resolution.files.to_mut(), &places, repository);
    }
    for (place, way) in ways(reads, files) {
        inputs.template_ways.entry(place).or_insert(way);
    }
}

/// The adopted plan without the exact watch of each place that the last failed build found without a
/// file. That watch has no limit, and the good build can have read a file there.
pub(super) fn adopted(state: &State) -> Plan {
    let mut plan = state.plan.clone();
    let ways = state.repairs.iter().flat_map(|repairs| &repairs.ways);
    for (place, _) in ways.filter(|(_, way)| way.limit == Limit::Place) {
        plan.exact.remove(place);
    }
    plan
}

/// Whether `path` is a limited place. Its way counts each file there, also after a failure.
pub(super) fn holds(plan: &Plan, path: &Path) -> bool {
    let way = plan.template_ways().get(path);
    way.is_some_and(|way| way.limit == Limit::Place)
}

/// The inputs of a failed build without its limited places.
pub(super) fn inputs(lookups: &CompileLookups, repository: &Path) -> WatchInputs {
    let mut inputs = lookups.inputs.clone();
    leave(&mut inputs.files, &lookups.reads.limited(), repository);
    inputs
}

/// The way to each limited place, as the build saw it. A file that is there now came too late.
pub(super) fn ways(reads: &ReadStates, files: &dyn Observers) -> TemplateWays {
    let ways = reads.limited().into_iter().map(|place| {
        let mut way = present(&place, Limit::Place, files);
        if let Some(end) = route(&place, files).end {
            way.places.entry(end).or_insert(None);
        }
        (place, way)
    });
    ways.collect()
}

fn leave(files: &mut BTreeSet<String>, places: &BTreeSet<PathBuf>, repository: &Path) {
    files.retain(|name| !places.contains(&repository.join(name)));
}

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_limited_tests.rs"]
mod serve_watch_limited_tests;
