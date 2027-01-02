//! The links on the way to a folder or a file, and what the platform finds behind them.

use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use mokly_catalogue::config::normalize;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::observer::Observer;
use mokly_watch::plan::{Limit, Plan, TemplateWay, TemplateWays};

use crate::serve_watch_files::Observers;
use crate::serve_watch_moves::Way;
use crate::serve_watch_state::State;

/// How many links one lookup follows. A circle of links has no end.
const LINKS: usize = 40;

/// The way that a written path leads.
#[derive(Default)]
pub(super) struct Route {
    /// The place that the path leads to, or none for a circle of links and for an entry that cannot
    /// be read. Below the last entry that exists, each name stays as it is written.
    pub(super) end: Option<PathBuf>,
    /// Each link on the way with its written target, and the first missing entry without one.
    places: BTreeMap<PathBuf, Option<PathBuf>>,
}

/// Follow each link on the way to `folder`. A `..` leaves the folder that a link before it reached.
pub(super) fn route(folder: &Path, files: &dyn Observers) -> Route {
    let mut route = Route::default();
    route.end = follow(folder, files, &mut route.places);
    route
}

fn follow(
    folder: &Path,
    files: &dyn Observers,
    places: &mut BTreeMap<PathBuf, Option<PathBuf>>,
) -> Option<PathBuf> {
    let mut end = PathBuf::new();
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
            // A later name can still leave this entry, and then stop in a circle.
            if !places.values().any(Option::is_none) {
                places.insert(next.clone(), None);
            }
            end = next;
        }
    }
    Some(end)
}

/// The names of `path`, the last one first.
fn names(path: &Path) -> Vec<OsString> {
    let names = path.components().rev();
    names.map(|name| name.as_os_str().to_owned()).collect()
}

/// The way of each written folder of `starts`, whose value is its real path in the bundle. A folder
/// that took the place of a link since then is no link. So its own place joins the way.
pub(super) fn ways(starts: &BTreeMap<PathBuf, PathBuf>, files: &dyn Observers) -> TemplateWays {
    let way = |(written, directory): (&PathBuf, &PathBuf)| {
        let Route { end, mut places } = route(written, files);
        let present = present(written, Limit::None, files).directory;
        if let Some(end) = end.filter(|_| present != *directory) {
            places.entry(end).or_insert(None);
        }
        let way = TemplateWay {
            directory: directory.clone(),
            places,
            limit: Limit::None,
        };
        (written.clone(), way)
    };
    starts.iter().map(way).collect()
}

/// The place that counts the changes of the way of `written`, when it is no longer the way of the last
/// bundle. A module can make the same link again in each run, which changes nothing.
fn moved(written: &Path, way: &TemplateWay, plan: &Plan, files: &dyn Observers) -> Option<PathBuf> {
    let now = present(written, way.limit, files);
    (now != *way).then(|| place(written, &now.directory, plan))
}

/// The ways of one drain that differ from the last bundle, each with its place. Each event came
/// before the first look at its way, so one look is enough for all of them.
#[derive(Default)]
pub(super) struct MovedWays(RefCell<BTreeMap<PathBuf, Option<PathBuf>>>);

impl MovedWays {
    /// The place that counts the changes of the way of `written`, when it differs.
    pub(super) fn place(
        &self,
        written: &Path,
        (way, plan): (&TemplateWay, &Plan),
        files: &dyn Observers,
    ) -> Option<PathBuf> {
        let mut looked = self.0.borrow_mut();
        let looked = looked.entry(written.into());
        looked
            .or_insert_with(|| moved(written, way, plan, files))
            .clone()
    }

    /// The place that counts `event` when only a link that a template import matches moved there. The
    /// names of the folder are then the same as in the last bundle. A module can make the link beside
    /// its place first. In a folder whose names are an input, that name is new, and it is gone again.
    /// A name that a rule or a source root takes counts by itself.
    pub(super) fn relinked(
        &self,
        plan: &Plan,
        event: &Event,
        files: &dyn Observers,
    ) -> Option<PathBuf> {
        let path = event.path.as_path();
        if plan.requires(path) {
            return None;
        }
        let links = |path: &Path| files.link(path).is_some() && files.entry(path).file;
        if let Some(way) = plan.template_ways().get(path) {
            let still = way.places.get(path)?.is_some() && links(path);
            return self.place(path, (way, plan), files).filter(|_| still);
        }
        let (folder, name) = (path.parent()?, path.file_name()?.to_str()?);
        let known = plan.resolution_directories.get(folder)?.contains(name);
        if known || event.kind == Kind::Directory || plan.authored(event).is_some() {
            return None;
        }
        let ways = plan.template_ways().iter();
        let mut beside = ways
            .filter(|(link, _)| link.parent() == Some(folder))
            .peekable();
        beside.peek()?;
        if files.link(path).is_some() || files.identity(path).ok()?.is_some() {
            return None;
        }
        beside
            .filter(|(link, _)| links(link))
            .find_map(|(link, way)| self.place(link, (way, plan), files))
    }
}

/// The place that counts a change after which `written` leads to `target`. Each file that the bundle
/// holds counts by itself. A module can make new files without end, so all of these count as one. No
/// path holds the separator.
fn place(written: &Path, target: &Path, plan: &Plan) -> PathBuf {
    let mut place = written.as_os_str().to_owned();
    if plan.exact.get(target) == Some(&Action::Rebuild) {
        place.push("\0");
        place.push(target);
    }
    place.into()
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
    let moved = |way: &&Unobserved<'_>| present(way.written, way.way.limit, files) != *way.way;
    let moved = ways.iter().filter(moved);
    moved.map(|way| Event::new(way.place.into(), Kind::Membership))
}

/// The ways of `plan` as they are now.
pub(super) fn present_ways(plan: &Plan, files: &dyn Observers) -> TemplateWays {
    let ways = plan.template_ways().iter();
    ways.map(|(written, way)| (written.clone(), present(written, way.limit, files)))
        .collect()
}

/// After a failed rebuild, follow the ways as they are now until the next good build. A link that
/// leads nowhere can lead to a folder later. The rebuild can miss a repair that came while it ran.
/// So the first way that changed since its begin gives an event.
pub(super) fn failed(state: &Mutex<State>, files: &dyn Observers) {
    let lock = || state.lock().unwrap_or_else(|error| error.into_inner());
    let adopted = lock().plan.clone();
    let mut ways = present_ways(&adopted, files);
    let mut repaired = BTreeSet::new();
    let (plan, observer) = {
        let mut state = lock();
        for (written, before) in std::mem::take(&mut state.begun) {
            let Some(way) = ways.get_mut(&written).filter(|way| **way != before) else {
                continue;
            };
            let place = place(&written, &way.directory, &adopted);
            let moved = moved_since(before, way);
            // The event of an input starts a rebuild before anything counts its way.
            let input = |event: &PathBuf| way.limit != Limit::None && adopted.requires(event);
            let uncounted = if adopted.places(&moved).next().is_some_and(input) {
                state.moves.first(Way::Template, &place)
            } else {
                !state.moves.counted(Way::Template, &place)
            };
            if uncounted {
                *way = moved;
                repaired.insert(written);
            }
        }
        state.ways = Some(ways);
        (state.active_plan(), state.observer.clone())
    };
    let unobserved = unobserved(&plan, observer.as_ref());
    if !unobserved.is_empty() && observer.replace(&plan).is_err() {
        lock().refresh = true;
    }
    let repaired = repaired.iter().filter_map(|written| {
        let place = plan.places(plan.template_ways().get(written)?).next()?;
        Some(Event::new(place.clone(), Kind::Membership))
    });
    let events: Vec<_> = changed(&unobserved, files)
        .chain(repaired)
        .map(Ok)
        .collect();
    if !events.is_empty() {
        observer.replay(events);
    }
}

/// The way `before`, with each place of the way `now`. It differs from each present way.
pub(super) fn moved_since(mut before: TemplateWay, now: &TemplateWay) -> TemplateWay {
    for (place, target) in &now.places {
        let place = before.places.entry(place.clone());
        place.or_insert_with(|| target.clone());
    }
    before
}

/// As in the record of the bundle, a folder that is gone keeps its written path.
pub(super) fn present(written: &Path, limit: Limit, files: &dyn Observers) -> TemplateWay {
    let real = files.identity(written).ok().flatten();
    let Route { end, mut places } = route(written, files);
    if let Some(end) = end.filter(|end| limit == Limit::Place && !files.entry(end).file) {
        places.entry(end).or_insert(None);
    }
    TemplateWay {
        directory: real.unwrap_or_else(|| written.into()),
        places,
        limit,
    }
}

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_ways_tests.rs"]
pub(crate) mod serve_watch_ways_tests;

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_file_links_tests.rs"]
mod serve_watch_file_links_tests;
