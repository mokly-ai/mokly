//! A folder at a watch root or above it that each rebuild moves again starts one rebuild only.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};

use mokly_watch::event::{Action, Event};
use mokly_watch::plan::Plan;

use crate::serve_watch_files::{self, Observers};
use crate::serve_watch_limited;
use crate::serve_watch_state::State;

/// The rebuilds in a row that the changes of one way to a missing file start.
const LATE_LIMIT: u32 = 10;

/// The time after which the count starts again. The time of the rebuilds in between does not count.
const LATE_PAUSE: Duration = Duration::from_secs(30);

/// Why Serve takes a change. Each way counts by itself, so that a change that Serve takes in one
/// way never uses up the first change of another way.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(super) enum Way {
    /// The platform names the move of a folder at a watch root or above it.
    Named,
    /// Another folder took the place of a folder that a failed plugin reported, or of one above
    /// it, before Serve watched that place.
    Unwatched,
    /// A later change of a folder hides its move.
    Hidden,
    /// A watch rule matches the change only behind a link.
    Linked,
    /// Only the recovery of a hidden move gave the watch that tells of the change.
    Recovered,
    /// A template import matches other files than the last bundle holds.
    Template,
}

/// The time of the last good rebuild, and the folders that moved during one since Serve started.
///
/// A plugin can replace its output folder in each compile, and a person can move a folder while a
/// rebuild runs. The two look the same. So the first such move counts as an edit, and a later one
/// counts as the write of a plugin. A move outside a rebuild always counts as an edit.
#[derive(Default)]
pub(super) struct Moves {
    began: Option<SystemTime>,
    ended: Option<SystemTime>,
    repeated: BTreeSet<(Way, PathBuf)>,
    /// When the rebuild that runs began, and the time that all earlier ones took.
    rebuilds: Option<SystemTime>,
    spent: Duration,
    late: BTreeMap<PathBuf, Late>,
}

/// The rebuilds in a row that the changes of one way started.
struct Late {
    /// When the preparation before the last one of them began.
    after: SystemTime,
    at: SystemTime,
    /// The time that all rebuilds had taken then.
    spent: Duration,
    count: u32,
}

impl Moves {
    /// A preparation begins at `now`. The window opens with the first one after an adoption.
    pub(super) fn begin(&mut self, now: SystemTime) {
        self.rebuilds.get_or_insert(now);
        if self.ended.take().is_some() || self.began.is_none() {
            self.began = Some(now);
        }
    }

    /// Serve adopts the candidate of the last preparation at `now`.
    pub(super) fn end(&mut self, now: SystemTime) {
        self.ended = Some(now);
        self.finish(now);
    }

    /// The rebuild that runs ends at `now`, good or not.
    pub(super) fn finish(&mut self, now: SystemTime) {
        if let Some(began) = self.rebuilds.take() {
            self.spent += now.duration_since(began).unwrap_or_default();
        }
    }

    /// Whether the move of `path` at `time` starts a rebuild.
    pub(super) fn starts(&mut self, path: &Path, time: Option<SystemTime>) -> bool {
        !self.during(time) || self.first(Way::Named, path)
    }

    /// Whether `time` lies in the last good rebuild, or in the one that runs.
    pub(super) fn during(&self, time: Option<SystemTime>) -> bool {
        self.began.zip(time).is_some_and(|(began, time)| {
            serve_watch_files::earliest(began, time) <= time
                && self.ended.is_none_or(|ended| time <= ended)
        })
    }

    /// Whether a change of `path` during a rebuild already counted as an edit in this way.
    pub(super) fn counted(&self, way: Way, path: &Path) -> bool {
        self.repeated.contains(&(way, path.into()))
    }

    /// Whether no earlier change of `path` during a rebuild counted as an edit in this way.
    pub(super) fn first(&mut self, way: Way, path: &Path) -> bool {
        self.repeated.insert((way, path.into()))
    }

    /// Whether a change of the way of `written` at `now` starts one more rebuild, when the last
    /// preparation began at `after`. A program can make the missing file and delete it in turns
    /// some time after each rebuild, which looks like the edits of a person.
    pub(super) fn again(&mut self, written: &Path, after: SystemTime, now: SystemTime) -> bool {
        let late = self.late.entry(written.into()).or_insert(Late {
            after,
            at: now,
            spent: self.spent,
            count: 1,
        });
        let since = now.duration_since(late.at).unwrap_or_default();
        let idle = since.saturating_sub(self.spent - late.spent);
        if idle > LATE_PAUSE {
            late.count = 1;
        } else if late.after != after {
            late.count = late.count.saturating_add(1);
        } else {
            return late.count <= LATE_LIMIT;
        }
        late.after = after;
        late.at = now;
        late.spent = self.spent;
        late.count <= LATE_LIMIT
    }
}

/// Whether the move of a folder at a root or above one starts the next rebuild after a success.
pub(super) fn moves(state: &Mutex<State>, event: &Event, files: &dyn Observers) -> bool {
    let time = files.renamed(&event.path);
    let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
    state.moves.starts(&event.path, time)
}

/// The action of an event by itself. A file that blocks the way to a folder needs a look at the
/// disk, because a new file there repairs nothing.
pub(super) fn classify(plan: &Plan, event: &Event, files: &dyn Observers) -> Option<Action> {
    let action = plan.classify(event);
    let mut replaced = plan.replaced(event);
    let filled = || serve_watch_limited::filled(plan, &event.path, files);
    if action < Some(Action::Rebuild) && (replaced.any(|file| files.leads_on(file)) || filled()) {
        return Some(Action::Rebuild);
    }
    action
}

#[cfg(test)]
#[path = "_tests_/serve_watch_moves_tests.rs"]
mod serve_watch_moves_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_hidden_tests.rs"]
mod serve_watch_hidden_tests;

#[cfg(all(test, unix))]
#[path = "_tests_/serve_watch_native_tests.rs"]
mod serve_watch_native_tests;
