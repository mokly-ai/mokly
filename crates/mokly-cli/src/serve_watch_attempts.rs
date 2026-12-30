//! A failed rebuild whose own writes start the next one stops after the same failure twice.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use mokly_model::build_state::BuildDiagnostic;

use crate::serve_watch_files;

/// The same failures in a row after which a new file name starts no rebuild. A plugin can choose
/// another name for each run.
const NEW_NAME_LIMIT: u32 = 3;

/// The failures in a row, each started only by the writes of the one before it, after which such a
/// write starts no rebuild. A plugin can fail with another text, or name another file, each time.
const OWN_WRITE_LIMIT: u32 = 10;

/// The failed rebuilds since the last adopted candidate.
///
/// A plugin or a module can write a file and then fail. Only the inputs of the adopted
/// candidate prove that such a write matters, so a change of another file starts a rebuild
/// without a limit only when it is newer than the failure.
#[derive(Default)]
pub(super) struct Attempts {
    /// When the current rebuild began.
    began: Option<SystemTime>,
    failed: Option<Failed>,
    /// Whether a write of the last failed rebuild starts the next one.
    own: bool,
    /// Whether another change starts the next one too.
    other: bool,
}

/// The last failed rebuild.
struct Failed {
    failure: Vec<BuildDiagnostic>,
    began: SystemTime,
    ended: SystemTime,
    /// The same failures in a row, each started only by the writes of the one before it.
    count: u32,
    /// The failures in a row that started like this, with any text.
    runs: u32,
    /// The files whose write during these failures already started a rebuild.
    started: BTreeSet<PathBuf>,
}

/// A change after a failure, of a file that is no input of the adopted candidate.
pub(super) struct Change<'a> {
    pub(super) path: &'a Path,
    /// The failure names the file.
    pub(super) named: bool,
    /// The file still exists.
    pub(super) present: bool,
    pub(super) time: Option<SystemTime>,
}

/// How Serve saw a change after a failure.
#[derive(Clone, Copy)]
pub(super) struct Seen {
    /// The first events after the failed rebuild named it.
    pub(super) during: bool,
    /// A program can set the time of the file, as on Windows.
    pub(super) settable: bool,
}

impl Attempts {
    /// A rebuild begins at `now`. A rebuild that prepares twice keeps its first time. Give whether
    /// this preparation is its first one.
    pub(super) fn begin(&mut self, now: SystemTime) -> bool {
        let first = self.began.is_none();
        self.began.get_or_insert(now);
        first
    }

    /// The rebuild that began last fails at `now`.
    pub(super) fn fail(&mut self, failure: Vec<BuildDiagnostic>, now: SystemTime) {
        let previous = self.failed.take().filter(|_| self.own && !self.other);
        let runs = previous
            .as_ref()
            .map_or(1, |last| last.runs.saturating_add(1));
        let same = previous.filter(|last| last.failure == failure);
        let (count, started) = same.map_or((1, BTreeSet::new()), |last| {
            (last.count.saturating_add(1), last.started)
        });
        self.failed = Some(Failed {
            failure,
            began: self.began.take().unwrap_or(now),
            ended: now,
            count,
            runs,
            started,
        });
        self.own = false;
        self.other = false;
    }

    /// Whether `time` lies in the last failed rebuild.
    pub(super) fn wrote(&self, time: Option<SystemTime>) -> bool {
        self.failed
            .as_ref()
            .zip(time)
            .is_some_and(|(failed, time)| {
                serve_watch_files::earliest(failed.began, time) <= time && time <= failed.ended
            })
    }

    /// A change of an input of the adopted candidate starts the next rebuild.
    pub(super) fn input(&mut self) {
        self.other = true;
    }

    /// Whether `change` starts a rebuild. A write during the failed rebuild can be a repair of the
    /// author or an output of the project, so each file starts one rebuild until the failure
    /// changes. A file that the failure does not name then also needs a name that lasts. No such
    /// write starts a rebuild after `OWN_WRITE_LIMIT` failures.
    pub(super) fn starts(&mut self, change: &Change<'_>) -> bool {
        let own = self.wrote(change.time);
        let Some(failed) = &mut self.failed else {
            return true;
        };
        if !own {
            self.other = true;
            return true;
        }
        let unnamed = !change.named
            && failed.count > 1
            && (!change.present || failed.count >= NEW_NAME_LIMIT);
        let limited = unnamed || failed.runs >= OWN_WRITE_LIMIT;
        let starts = !limited && failed.started.insert(change.path.into());
        self.own |= starts;
        starts
    }

    /// When a change with the file time `time` came, seen at `now`. A change that Serve saw `during`
    /// the last failed rebuild counts as one at its end. Only a time that no program can set proves
    /// that a change came after that end.
    pub(super) fn time(&self, time: SystemTime, now: SystemTime, seen: Seen) -> SystemTime {
        match &self.failed {
            Some(failed)
                if seen.during && (seen.settable || time <= failed.ended || time > now) =>
            {
                failed.ended
            }
            _ => time,
        }
    }
}

#[cfg(test)]
#[path = "_tests_/serve_watch_attempts_tests.rs"]
mod serve_watch_attempts_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_ahead_tests.rs"]
mod serve_watch_ahead_tests;
