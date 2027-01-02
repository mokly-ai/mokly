//! Event classification and directory IO run outside the async serving task.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use mokly_server::error::ServerError;
use mokly_watch::error::Error;
use mokly_watch::event::{Action, Event, Kind, Source};
use mokly_watch::plan::Plan;

use crate::serve_watch::failure;
use crate::serve_watch_attempts::{Attempts, Change, Seen};
use crate::serve_watch_files::Observers;
use crate::serve_watch_moves::{Way, classify, moves};
use crate::serve_watch_state::{Retry, State};
use crate::serve_watch_ways;

type Accepted = Vec<(Event, Action)>;
pub(super) fn drain(
    state: Arc<Mutex<State>>,
    files: &dyn Observers,
) -> (Accepted, Vec<ServerError>, bool) {
    let (plan, observer, retry, resources, ended, loads) = {
        let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
        let pending = std::mem::take(&mut state.pending);
        let refresh = std::mem::take(&mut state.refresh);
        state.plan.resources(&pending);
        (
            state.active_plan(),
            state.observer.clone(),
            state.retry(),
            !pending.is_empty() || refresh,
            std::mem::take(&mut state.ended),
            state.main_loads.clone(),
        )
    };
    let look = Look {
        state: &state,
        plan: &plan,
        retry: retry.as_ref(),
        files,
        ended,
        moved: Default::default(),
    };
    let mut errors = Vec::new();
    let mut accepted = Vec::new();
    let (mut rescan, mut scan) = (false, None);
    let mut accept = |event: Event, (action, written): Found| -> Option<(Event, Found)> {
        let origin = loads.origin(&event, &plan, files);
        let Some(origin) = origin.or_else(|| loads.retry(&event, retry.is_some(), files)) else {
            return Some((event, (action, written)));
        };
        if retry
            .as_ref()
            .is_none_or(|retry| look.starts(retry, &event))
        {
            loads.starts(&event.path, action, origin);
            // One save has one name, also when another path of the file reports it.
            let path = written.unwrap_or(event.path);
            accepted.push((Event { path, ..event }, action));
        }
        None
    };
    let mut own = Vec::new();
    for event in observer.take() {
        match event {
            Ok(mut event) => {
                scan = scan.max(look.scan(&event));
                if let Some(found) = look.action(&mut event) {
                    own.extend(accept(event, found));
                }
            }
            Err(Error::Rescan) => rescan = true,
            Err(error) => errors.push(failure(error)),
        }
    }
    let update = match scan {
        Some(Scan::Named) => observer.rescan(&plan),
        Some(Scan::Recovery) => observer.recover(&plan),
        None if resources => observer.replace(&plan),
        None => Ok(()),
    };
    if let Err(error) = update {
        let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
        if !state.attach_reported {
            errors.push(failure(error));
            state.attach_reported = true;
        }
    }
    // The watch of a folder that `main.*` made again starts above, after the first look at it. A
    // later change of the folder, such as a new mode, can hide the folder in its event.
    for (event, found) in own {
        accept(event, found);
    }
    (accepted, errors, rescan)
}

/// The action of an event, and the written path of a rule that matches it only behind a link.
type Found = (Action, Option<PathBuf>);

/// Why the observer must look for new folders. A change that the platform names is reason enough,
/// and any other one needs a recovery.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Scan {
    Recovery,
    Named,
}

/// What decides on the events of one drain.
pub(super) struct Look<'a> {
    pub(super) state: &'a Mutex<State>,
    pub(super) plan: &'a Plan,
    pub(super) retry: Option<&'a Retry>,
    files: &'a dyn Observers,
    /// A rebuild ended just before, so the events came while it ran.
    ended: bool,
    moved: serve_watch_ways::MovedWays,
}

impl Look<'_> {
    /// Whether `event`, as it came, needs a scan.
    fn scan(&self, event: &Event) -> Option<Scan> {
        let plan = self.plan;
        let place = plan.ancestors.contains_key(&event.path)
            || plan.roots.contains(&event.path)
            || plan.leads_to_template(&event.path);
        let linked = |path: &Path| plan.only_linked(path);
        let named = event.source == Source::Named
            && event.kind != Kind::Modify
            && !event.path.parent().is_some_and(linked)
            && (event.kind == Kind::Directory || place && !linked(&event.path));
        if named {
            return Some(Scan::Named);
        }
        (event.moved || event.kind == Kind::Directory || place).then_some(Scan::Recovery)
    }

    /// The strongest action of `event`, which becomes a folder move when a hidden one gives it.
    fn action(&self, event: &mut Event) -> Option<Found> {
        let moved = std::mem::take(&mut event.moved);
        // The observer keeps such a change of a folder only for the move before it. A folder
        // that only got a new mode, owner, or time by itself never comes here.
        let named = match event.kind {
            Kind::Modify => None,
            Kind::Metadata => {
                event.kind = Kind::File;
                self.named(event)
            }
            _ => self.named(event),
        };
        if moved {
            let folder = Event::new(event.path.clone(), Kind::Directory);
            if let Some(hidden) = self.hidden(&folder, named.as_ref().map(|found| found.0)) {
                *event = folder;
                return Some(hidden);
            }
            return self.template(&folder, named);
        }
        self.template(event, named)
    }

    /// The rebuild of a template import that matches other files after `event`, unless `found`
    /// already rebuilds. A plugin can write such a file in each compile, under a new name too.
    fn template(&self, event: &Event, found: Option<Found>) -> Option<Found> {
        if found.as_ref().map(|found| found.0) >= Some(Action::Rebuild) {
            return found;
        }
        let mut starts = false;
        for start in (self.plan).matched_anew(event, |path| self.files.entry(path)) {
            starts |= self.once(Way::Template, start, event);
        }
        for (written, way) in self.plan.ways_through(&event.path) {
            let place = self.moved.place(written, (way, self.plan), self.files);
            starts |= place.is_some_and(|place| self.once(Way::Template, &place, event))
                && way.limit.counter(written).is_none_or(|way| self.again(way));
        }
        starts.then_some((Action::Rebuild, None)).or(found)
    }

    /// The strongest action of the change that the kind of `event` names.
    fn named(&self, event: &Event) -> Option<Found> {
        let mut action = classify(self.plan, event, self.files).max(self.below(&event.path));
        if action.is_none() && self.retry.is_some_and(|retry| retry.accepts(event)) {
            action = Some(Action::Rebuild);
        }
        // Without the recovery, such an event would not exist. So it counts once.
        if action.is_some()
            && event.source == Source::Recovered
            && !self.once(Way::Recovered, self.plan.root_of(&event.path), event)
        {
            return None;
        }
        if self.spent(event) {
            return None;
        }
        // A module can move a link in each run. `template` counts the move for a weaker action.
        if action == Some(Action::Rebuild)
            && self.retry.is_none()
            && let Some(place) = self.moved.relinked(self.plan, event, self.files)
            && !self.once(Way::Template, &place, event)
        {
            return None;
        }
        let moved = self.plan.moved(event).filter(|moved| Some(*moved) > action);
        if moved.is_some() && (self.retry.is_some() || moves(self.state, event, self.files)) {
            action = moved;
        }
        self.linked(event, action)
            .or(action.map(|action| (action, None)))
    }

    /// The action of the move of `folder` that a later change hid, when it is above `floor`.
    fn hidden(&self, folder: &Event, floor: Option<Action>) -> Option<Found> {
        let action = classify(self.plan, folder, self.files).max(self.plan.moved(folder));
        let action = action
            .filter(|action| Some(*action) > floor)
            .filter(|_| self.once(Way::Hidden, self.plan.root_of(&folder.path), folder));
        self.linked(folder, action.max(floor))
            .or(action.map(|action| (action, None)))
    }

    /// The action of a rule that matches `event` only behind a link, when it is above `floor`.
    fn linked(&self, event: &Event, floor: Option<Action>) -> Option<Found> {
        let linked = self.plan.behind_link(event)?;
        let starts = Some(linked.action) > floor && self.once(Way::Linked, linked.rule, event);
        starts.then_some((linked.action, Some(linked.path)))
    }

    /// Whether `event` counts as an edit. A plugin can move a folder and set its mode, or write
    /// behind a rule link, in each compile and with any file time. So the first such change of
    /// `place` during a rebuild counts as an edit, and each later one as the write of a plugin.
    pub(super) fn once(&self, way: Way, place: &Path, event: &Event) -> bool {
        let touched = self.files.touched(&event.path);
        let time = if event.kind == Kind::Directory {
            self.files.renamed(&event.path)
        } else {
            touched
        };
        let now = self.files.now();
        let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let wrote = if state.failed {
            let time = self.time(&state.attempts, touched, now);
            state.attempts.wrote(time)
        } else {
            self.ended || state.moves.during(time)
        };
        let during = wrote || time.is_some_and(|time| time > now);
        !during || state.moves.first(way, place)
    }

    /// Whether the way of `written` starts one more rebuild.
    pub(super) fn again(&self, written: &Path) -> bool {
        let now = self.files.now();
        let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let after = state.started;
        state.moves.again(written, after, now)
    }

    /// When a change with the time `touched` came after a failure, seen at `now`.
    fn time(
        &self,
        attempts: &Attempts,
        touched: Option<SystemTime>,
        now: SystemTime,
    ) -> Option<SystemTime> {
        let seen = Seen {
            during: self.ended,
            settable: cfg!(not(unix)),
        };
        touched.map(|time| attempts.time(time, now, seen))
    }

    /// Whether an accepted event after a failure starts the next rebuild.
    fn starts(&self, retry: &Retry, event: &Event) -> bool {
        let state = || self.state.lock().unwrap_or_else(|e| e.into_inner());
        if state().repeats(&event.path) {
            return false;
        }
        if retry.adopted(event) {
            state().attempts.input();
            return true;
        }
        let (touched, now) = (self.files.touched(&event.path), self.files.now());
        let regular = self.files.modified(&event.path).is_some();
        let mut state = state();
        let time = self.time(&state.attempts, touched, now);
        state.attempts.starts(&Change {
            path: &event.path,
            named: retry.named(event),
            // Only a regular file has a time here, so a folder counts as present.
            present: event.kind == Kind::Directory || regular,
            time,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/serve_watch_templates_tests.rs"]
pub(crate) mod serve_watch_templates_tests;
