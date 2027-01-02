//! The ways to the folders that consumer plugins reported. Serve watches the written path and the real
//! path of such a folder. A link between them, which is on neither path, needs a way.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::SystemTime;

use mokly_cli::serve::PreparedServe;
use mokly_css::dependencies::DirectoryDependency;
use mokly_watch::event::Event;
use mokly_watch::observer::Observer;
use mokly_watch::plan::{Limit, Plan, TemplateWay, TemplateWays};

use crate::serve_watch_files::Observers;
use crate::serve_watch_limited;
use crate::serve_watch_moves::Way;
use crate::serve_watch_plan::PlanInputs;
use crate::serve_watch_reports;
use crate::serve_watch_rules;
use crate::serve_watch_state::{State, lock};
use crate::serve_watch_ways::{moved_since, present};

/// The present way of each of `folders` with a link between its written path and its real path.
pub(super) fn ways<'d>(
    folders: impl IntoIterator<Item = &'d DirectoryDependency>,
    repository: &Path,
    files: &dyn Observers,
) -> TemplateWays {
    let mut ways = present_ways(folders, repository, files);
    ways.retain(|written, way| linked(written, way));
    ways
}

fn present_ways<'d>(
    folders: impl IntoIterator<Item = &'d DirectoryDependency>,
    repository: &Path,
    files: &dyn Observers,
) -> TemplateWays {
    let folders: BTreeSet<_> = folders.into_iter().map(|folder| &folder.path).collect();
    let ways = folders.into_iter().map(|folder| {
        let written = repository.join(folder);
        let way = present(&written, Limit::Shared, files);
        (written, way)
    });
    ways.collect()
}

fn linked(written: &Path, way: &TemplateWay) -> bool {
    let mut places = way.places.keys();
    places.any(|place| !written.starts_with(place))
}

/// The inputs of the plan of `prepared`. A plugin can read its folder before a link on the way gets
/// another target, or becomes a folder, in the same build. So the way from the begin of the build counts
/// as the one of the build, until a change of it during a build started a rebuild.
pub(super) fn inputs<'p>(
    prepared: &'p PreparedServe,
    state: &Mutex<State>,
    files: &dyn Observers,
) -> PlanInputs<'p> {
    let links = serve_watch_rules::links(&prepared.config, files);
    let mut inputs = PlanInputs::of(prepared, links, files);
    serve_watch_limited::follow(&mut inputs, prepared, files);
    let repository = &prepared.config.repo_root;
    let ways = present_ways(inputs.directories.iter(), repository, files);
    let state = lock(state);
    for (written, mut way) in ways {
        let before = state.begun.get(&written).filter(|before| {
            before.limit == Limit::Shared
                && **before != way
                && !state.moves.counted(Way::Template, &written)
        });
        if let Some(before) = before {
            way = moved_since(before.clone(), &way);
        }
        if linked(&written, &way) {
            inputs.template_ways.entry(written).or_insert(way);
        }
    }
    inputs
}

/// The `reported` folders of a failed build and the folders above them whose place `observer` does not
/// watch yet, and each link that only the way to one of them needs.
pub(super) fn unseen(
    reported: &BTreeSet<DirectoryDependency>,
    (plan, observer): (&Plan, &dyn Observer),
    state: &Mutex<State>,
    files: &dyn Observers,
) -> BTreeSet<PathBuf> {
    let links: BTreeSet<_> = {
        let mut state = lock(state);
        let ways = new_ways(&mut state).into_iter();
        ways.flat_map(|way| plan.places(way).cloned()).collect()
    };
    let folders = reported.iter();
    let folders = folders.map(|folder| plan.repository.join(&folder.path));
    let mut places =
        serve_watch_reports::unseen(folders.chain(links.iter().cloned()), plan, observer, files);
    places.extend(links);
    places
}

/// An event for each of `places` that another folder or link took since the failed build started. A
/// plugin can do so in each run, so each place counts once. The record of a way through such a link then
/// differs from the present one.
pub(super) fn replaced(
    places: &BTreeSet<PathBuf>,
    started: SystemTime,
    state: &Mutex<State>,
    files: &dyn Observers,
) -> Vec<Event> {
    let mut replaced = serve_watch_reports::replaced(places, started, files);
    if replaced.is_empty() {
        return Vec::new();
    }
    let mut state = lock(state);
    replaced.retain(|path| state.moves.first(Way::Unwatched, path));
    for way in new_ways(&mut state) {
        for (place, target) in &mut way.places {
            if replaced.iter().any(|path| place.starts_with(path)) {
                *target = None;
            }
        }
    }
    replaced.into_iter().map(Event::inferred).collect()
}

/// The ways to the folders that only the failed build reported.
fn new_ways(state: &mut State) -> Vec<&mut TemplateWay> {
    let adopted = state.plan.template_ways();
    let repairs = state.repairs.iter_mut();
    let ways = repairs.flat_map(|repairs| &mut repairs.ways);
    let new =
        ways.filter(|(written, way)| way.limit == Limit::Shared && !adopted.contains_key(*written));
    new.map(|(_, way)| way).collect()
}

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_folders_tests.rs"]
mod serve_watch_folders_tests;
