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
use crate::serve_watch_ways::present;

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

/// The adopted plan, where each place that the last failed build found without a file has only its
/// way. An exact watch has no limit, and the good build can have read a file there.
pub(super) fn adopted(state: &State) -> Plan {
    let mut plan = state.plan.clone();
    let ways = state.repairs.iter().flat_map(|repairs| &repairs.ways);
    let limited = ways.filter(|(_, way)| way.limit == Limit::Place);
    let limited = limited.map(|(place, way)| (place.clone(), way.clone()));
    let limited: TemplateWays = limited.collect();
    plan.exact.retain(|path, _| !limited.contains_key(path));
    plan.follow_templates(&limited);
    plan
}

/// Whether a file that the bundle looked for came with the folder at the limited place `path`.
pub(super) fn filled(plan: &Plan, path: &Path, files: &dyn Observers) -> bool {
    let mut below = plan.exact.keys().filter(|file| file.starts_with(path));
    plan.limits(path) && below.any(|file| files.entry(file).file)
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
        if files.entry(&way.directory).file {
            way.places.insert(way.directory.clone(), None);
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
