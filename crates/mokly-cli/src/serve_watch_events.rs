//! Event classification and directory IO run outside the async serving task.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_server::error::ServerError;
use mokly_watch::error::Error;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use crate::serve_watch::failure;
use crate::serve_watch_attempts::{Change, Seen};
use crate::serve_watch_files::Observers;
use crate::serve_watch_moves::Way;
use crate::serve_watch_state::{Retry, State};

type Accepted = Vec<(Event, Action)>;
pub(super) fn drain(
    state: Arc<Mutex<State>>,
    files: &dyn Observers,
) -> (Accepted, Vec<ServerError>, bool) {
    let (plan, observer, retry, resources, ended) = {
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
        )
    };
    let look = Look {
        state: &state,
        observer: observer.as_ref(),
        plan: &plan,
        retry: retry.as_ref(),
        files,
        ended,
    };
    let mut directories = false;
    let mut errors = Vec::new();
    let mut accepted = Vec::new();
    let mut rescan = false;
    for event in observer.take() {
        match event {
            Ok(mut event) => {
                directories |= event.moved
                    || event.kind == Kind::Directory
                    || plan.ancestors.contains_key(&event.path)
                    || plan.roots.contains(&event.path);
                if let Some((action, written)) = look.action(&mut event)
                    && retry
                        .as_ref()
                        .is_none_or(|retry| look.starts(retry, &event))
                {
                    // One save has one name, also when another path of the file reports it.
                    event.path = written.unwrap_or(event.path);
                    accepted.push((event, action));
                }
            }
            Err(Error::Rescan) => rescan = true,
            Err(error) => errors.push(failure(error)),
        }
    }
    let update = if directories {
        observer.rescan(&plan)
    } else if resources {
        observer.replace(&plan)
    } else {
        Ok(())
    };
    if let Err(error) = update {
        let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
        if !state.attach_reported {
            errors.push(failure(error));
            state.attach_reported = true;
        }
    }
    (accepted, errors, rescan)
}

/// The action of an event, and the written path of a rule that matches it only behind a link.
type Found = (Action, Option<PathBuf>);

/// What decides on the events of one drain.
struct Look<'a> {
    state: &'a Mutex<State>,
    observer: &'a dyn Observer,
    plan: &'a Plan,
    retry: Option<&'a Retry>,
    files: &'a dyn Observers,
    /// A rebuild ended just before, so the events came while it ran.
    ended: bool,
}

impl Look<'_> {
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
            self.recover(&folder.path);
            let floor = named.as_ref().map(|found| found.0);
            if let Some(hidden) = self.hidden(&folder, floor) {
                *event = folder;
                return Some(hidden);
            }
        }
        named
    }

    /// Keep a folder that Serve sees again only because a hidden or a linked move during a rebuild
    /// gives it a new watch.
    fn recover(&self, folder: &Path) {
        if self.ended && !self.observer.follows(folder) {
            let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
            state.recovered.insert(folder.into());
        }
    }

    /// Whether a change below a recovered folder is one more write of a plugin. A required file or
    /// folder keeps its own watch, so its changes always count.
    fn repeats(&self, event: &Event) -> bool {
        let recovered = {
            let state = self.state.lock().unwrap_or_else(|e| e.into_inner());
            let mut folders = event.path.ancestors().skip(1);
            folders.any(|folder| {
                state.recovered.contains(folder) && !self.plan.ancestors.contains_key(folder)
            })
        };
        recovered && !self.once(Way::Recovered, self.plan.root_of(&event.path), event)
    }

    /// The strongest action of the change that the kind of `event` names.
    fn named(&self, event: &Event) -> Option<Found> {
        let mut action = classify(self.plan, event, self.files);
        if action.is_some() && self.repeats(event) {
            return None;
        }
        if action.is_none() && self.retry.is_some_and(|retry| retry.accepts(event)) {
            action = Some(Action::Rebuild);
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
        if event.kind == Kind::Directory && linked.whole() {
            self.recover(linked.rule);
        }
        let starts = Some(linked.action) > floor && self.once(Way::Linked, linked.rule, event);
        starts.then_some((linked.action, Some(linked.path)))
    }

    /// Whether `event` counts as an edit. A plugin can move a folder and set its mode, or write
    /// behind a rule link, in each compile and with any file time. So the first such change of
    /// `place` during a rebuild counts as an edit, and each later one as the write of a plugin.
    /// After a failure, `starts` decides instead.
    fn once(&self, way: Way, place: &Path, event: &Event) -> bool {
        let time = if event.kind == Kind::Directory {
            self.files.renamed(&event.path)
        } else {
            self.files.touched(&event.path)
        };
        let now = self.files.now();
        let mut state = self.state.lock().unwrap_or_else(|e| e.into_inner());
        let during = self.ended || state.moves.during(time) || time.is_some_and(|time| time > now);
        state.failed || !during || state.moves.first(way, place)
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
        let seen = Seen {
            during: self.ended,
            settable: cfg!(not(unix)),
        };
        let time = touched.map(|time| state.attempts.time(time, now, seen));
        state.attempts.starts(&Change {
            path: &event.path,
            named: retry.named(event),
            // Only a regular file has a time here, so a folder counts as present.
            present: event.kind == Kind::Directory || regular,
            time,
        })
    }
}

/// Whether the move of a folder at a root or above one starts the next rebuild after a success.
fn moves(state: &Mutex<State>, event: &Event, files: &dyn Observers) -> bool {
    let time = files.renamed(&event.path);
    let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
    state.moves.starts(&event.path, time)
}

/// The action of an event by itself. A file that blocks the way to a folder needs a look at the
/// disk, because a new file there repairs nothing.
fn classify(plan: &Plan, event: &Event, files: &dyn Observers) -> Option<Action> {
    let action = plan.classify(event);
    let mut replaced = plan.replaced(event);
    if action < Some(Action::Rebuild) && replaced.any(|file| files.leads_on(file)) {
        return Some(Action::Rebuild);
    }
    action
}
