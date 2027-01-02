//! The places without a file that a build can fill again and again. Serve follows each one as a way with
//! a limit, and not as an input, because each change of an input starts a rebuild.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use mokly_cli::serve::PreparedServe;
use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_source_interface::read_states::ReadStates;
use mokly_watch::event::{Action, Event};
use mokly_watch::plan::{Limit, TemplateWays};

use crate::serve_watch_events::Look;
use crate::serve_watch_files::Observers;
use crate::serve_watch_moves::Way;
use crate::serve_watch_plan::PlanInputs;
use crate::serve_watch_state::lock;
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

impl Look<'_> {
    /// The action of an event at the limited place `path` for the exact inputs below it. A plugin can
    /// move the folder there in each run, so only an input that changed since its read counts.
    pub(super) fn below(&self, path: &Path) -> Option<Action> {
        if !self.plan.limits(path) {
            return None;
        }
        let reads: Vec<_> = {
            let state = lock(self.state);
            let failed = state.repairs.iter().map(|repairs| &repairs.reads);
            state.reads.iter().chain(failed).cloned().collect()
        };
        let changed = |file| reads.iter().any(|reads| reads.changed(file));
        let below = self.plan.exact.iter();
        let below = below.filter(|(file, _)| *file != path && file.starts_with(path));
        below
            .filter(|(file, action)| **action < Action::Rebuild || changed(file))
            .map(|(_, action)| *action)
            .max()
    }

    /// Whether the change of an input by `event` starts no rebuild, because each run can make it again.
    pub(super) fn spent(&self, event: &Event) -> bool {
        let place = &event.path;
        // The good build can have read a file at a place that the last failed build found empty. That
        // file keeps its exact watch, with a count of its own.
        if self.retry.is_some() && self.plan.limits(place) && self.plan.exact.contains_key(place) {
            return !(self.once(Way::Template, place, event) && self.again(place));
        }
        // A rebuild that changes a limited place leads to another result in the next one. So its
        // writes of the same inputs would start rebuilds without end.
        self.refilled() && self.during(event) && !self.again(Path::new("\0"))
    }

    /// Whether a limited place of the last build holds a file now.
    fn refilled(&self) -> bool {
        let mut ways = self.plan.template_ways().iter();
        ways.any(|(written, way)| {
            let moved = || self.moved.place(written, (way, self.plan), self.files);
            way.limit == Limit::Place && moved().is_some()
        })
    }

    /// Whether the way of `written` starts one more rebuild.
    pub(super) fn again(&self, written: &Path) -> bool {
        let now = self.files.now();
        let mut state = lock(self.state);
        let after = state.started;
        state.moves.again(written, after, now)
    }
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

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_refilled_tests.rs"]
mod serve_watch_refilled_tests;
