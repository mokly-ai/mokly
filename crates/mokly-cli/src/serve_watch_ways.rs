//! The links on the way to a folder, and what the platform finds behind them.

use std::collections::BTreeMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use mokly_catalogue::config::normalize;
use mokly_watch::event::{Event, Kind};
use mokly_watch::observer::Observer;
use mokly_watch::plan::{Plan, TemplateWay, TemplateWays};

use crate::serve_watch_files::Observers;
use crate::serve_watch_state::State;

/// How many links one lookup follows. A circle of links has no end.
const LINKS: usize = 40;

/// The way that a written path leads.
pub(super) struct Route {
    /// The place that the path leads to. Below the last entry that exists, each name stays as it is
    /// written.
    pub(super) end: PathBuf,
    /// Each link on the way with its written target, and the first missing entry without one.
    places: BTreeMap<PathBuf, Option<PathBuf>>,
}

/// Follow each link on the way to `folder`. A `..` leaves the folder that a link before it reached.
pub(super) fn route(folder: &Path, files: &dyn Observers) -> Option<Route> {
    let mut end = PathBuf::new();
    let mut places = BTreeMap::new();
    let mut missing = None;
    let mut pending = names(folder);
    let mut links = 0;
    while let Some(name) = pending.pop() {
        if name == ".." {
            end.pop();
            continue;
        }
        let next = end.join(name);
        if !next.has_root() {
            // The drive of a Windows path.
            end = next;
        } else if let Some(target) = files.link(&next) {
            links += 1;
            if links > LINKS {
                return None;
            }
            let way = end.join(&target);
            places.insert(next, Some(target));
            // Windows takes a name and the `..` after it out of a target before it follows a link.
            pending.extend(names(&if cfg!(windows) { normalize(&way) } else { way }));
            end = PathBuf::new();
        } else if let Some(identity) = files.identity(&next).ok()? {
            end = identity;
        } else {
            missing.get_or_insert_with(|| next.clone());
            end = next;
        }
    }
    places.extend(missing.map(|path| (path, None)));
    Some(Route { end, places })
}

/// The names of `path`, the last one first.
fn names(path: &Path) -> Vec<OsString> {
    let names = path.components().rev();
    names.map(|name| name.as_os_str().to_owned()).collect()
}

/// The way of each written folder of `starts`, whose value is its real path in the bundle.
pub(super) fn ways(starts: &BTreeMap<PathBuf, PathBuf>, files: &dyn Observers) -> TemplateWays {
    let way = |(written, directory): (&PathBuf, &PathBuf)| {
        let places = places(written, files);
        let directory = directory.clone();
        (written.clone(), TemplateWay { directory, places })
    };
    starts.iter().map(way).collect()
}

/// Whether the folder that a template import writes as `written` still has the way of the last
/// bundle. A module can make the same link again in each run, which changes nothing.
pub(super) fn current(written: &Path, way: &TemplateWay, files: &dyn Observers) -> bool {
    present(written, files) == *way
}

/// A way with a place whose change gives no event.
pub(super) struct Unobserved<'p> {
    written: &'p Path,
    way: &'p TemplateWay,
    place: &'p Path,
}

/// The ways of `plan` that `observer` does not watch completely.
pub(super) fn unobserved<'p>(plan: &'p Plan, observer: &dyn Observer) -> Vec<Unobserved<'p>> {
    let observed = |place: &&PathBuf| place.parent().is_some_and(|path| observer.observes(path));
    let ways = plan.template_ways().iter();
    ways.filter_map(|(written, way)| {
        let place = plan.places(way).find(|place| !observed(place))?;
        Some(Unobserved {
            written,
            way,
            place,
        })
    })
    .collect()
}

/// An event for each of `ways` that leads to another folder now, or through another link.
pub(super) fn changed<'p>(
    ways: &'p [Unobserved<'p>],
    files: &'p dyn Observers,
) -> impl Iterator<Item = Event> + 'p {
    let moved = |way: &&Unobserved<'_>| !current(way.written, way.way, files);
    let moved = ways.iter().filter(moved);
    moved.map(|way| Event::new(way.place.into(), Kind::Membership))
}

/// After a failed rebuild, follow the ways as they are now until the next good build. A link that
/// leads nowhere can lead to a folder later.
pub(super) fn failed(state: &Mutex<State>, files: &dyn Observers) {
    let lock = || state.lock().unwrap_or_else(|error| error.into_inner());
    let plan = lock().active_plan();
    let ways = plan.template_ways().keys();
    let ways: TemplateWays = ways
        .map(|written| (written.clone(), present(written, files)))
        .collect();
    let (plan, observer) = {
        let mut state = lock();
        state.ways = Some(ways);
        (state.active_plan(), state.observer.clone())
    };
    let unobserved = unobserved(&plan, observer.as_ref());
    if unobserved.is_empty() {
        return;
    }
    if observer.replace(&plan).is_err() {
        lock().refresh = true;
    }
    let events: Vec<_> = changed(&unobserved, files).map(Ok).collect();
    if !events.is_empty() {
        observer.replay(events);
    }
}

/// As in the record of the bundle, a folder that is gone keeps its written path.
fn present(written: &Path, files: &dyn Observers) -> TemplateWay {
    let real = files.identity(written).ok().flatten();
    TemplateWay {
        directory: real.unwrap_or_else(|| written.into()),
        places: places(written, files),
    }
}

fn places(written: &Path, files: &dyn Observers) -> BTreeMap<PathBuf, Option<PathBuf>> {
    route(written, files).map_or_else(BTreeMap::new, |route| route.places)
}

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_ways_tests.rs"]
mod serve_watch_ways_tests;
