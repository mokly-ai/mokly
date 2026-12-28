//! The state of each file when one preparation first read it, for a later comparison with the disk.

use std::collections::hash_map::Entry;
use std::collections::{BTreeSet, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::error::Result;

/// The identity of the content of a regular file: `device:file:length:modified`, in decimals,
/// with the modification time in nanoseconds since 1970. The sidecar writes the same text, so
/// the states of both can be compared.
#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub struct FileState(String);

impl FileState {
    /// The state from its native parts. `object` holds the device and the file.
    pub fn new(object: &str, length: u64, modified: i128) -> Self {
        Self(format!("{object}:{length}:{modified}"))
    }

    fn modified(&self) -> Option<i128> {
        self.0.rsplit(':').next()?.parse().ok()
    }
}

impl From<String> for FileState {
    fn from(text: String) -> Self {
        Self(text)
    }
}

/// Reads file states without a read of their content.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = FileStatesMock))]
pub trait FileStates: Send + Sync {
    /// The state of the regular file that `path` reaches through its links, or none when it
    /// reaches no regular file.
    fn state(&self, path: &Path) -> Result<Option<FileState>>;
}

/// The links that a preparation followed to find a folder.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = FollowedLinksMock))]
pub trait FollowedLinks: Send + Sync {
    /// Whether the link at `path` has another written target now than when the preparation last
    /// followed it. Another path and a failed read give no change.
    fn moved(&self, path: &Path) -> bool;

    /// The files that end the way to a folder. Only a directory in the place of one leads on.
    fn blocked(&self) -> BTreeSet<PathBuf>;
}

/// What the reads of one path saw.
enum Seen {
    State(Option<FileState>),
    /// Two reads saw different states.
    Several,
}

/// The first state of each file that one preparation read. The state is taken before the read,
/// so a change after it gives another state, whatever its modification time says.
pub struct ReadStates {
    files: Arc<dyn FileStates>,
    started: SystemTime,
    seen: Mutex<HashMap<PathBuf, Seen>>,
    expected: Mutex<HashMap<PathBuf, Option<FileState>>>,
    links: OnceLock<Arc<dyn FollowedLinks>>,
}

impl ReadStates {
    /// Start the record of one preparation.
    pub fn new(files: Arc<dyn FileStates>) -> Self {
        Self {
            files,
            started: SystemTime::now(),
            seen: Mutex::default(),
            expected: Mutex::default(),
            links: OnceLock::new(),
        }
    }

    /// Compare each link that the preparation follows with the disk too. Only the first call
    /// has an effect.
    pub fn follow(&self, links: Arc<dyn FollowedLinks>) {
        let _ = self.links.set(links);
    }

    /// The files that end the way to a folder that this preparation follows.
    pub fn blocked(&self) -> BTreeSet<PathBuf> {
        self.links
            .get()
            .map_or_else(BTreeSet::new, |links| links.blocked())
    }

    /// Record the current state of `path`, unless an earlier read did. A failed read of the
    /// state records nothing.
    pub fn observe(&self, path: &Path) {
        if !self.lock().contains_key(path)
            && let Ok(state) = self.files.state(path)
        {
            self.record(path, state);
        }
    }

    /// Record that a lookup found nothing at `path`.
    pub fn absent(&self, path: &Path) {
        self.record(path, None);
    }

    /// Record that a compiler read a file with `state` under one of `paths`, the possible places
    /// of one input. The places that hold the file now get the state. When none does, the file
    /// left its place after the read, so each place gets the state.
    pub fn consumed(&self, paths: &BTreeSet<PathBuf>, state: &FileState) {
        let holds =
            |path: &&PathBuf| matches!(self.files.state(path), Ok(Some(now)) if now == *state);
        let holding: Vec<_> = paths.iter().filter(holds).collect();
        let read = if holding.is_empty() {
            paths.iter().collect()
        } else {
            holding
        };
        for path in read {
            self.record(path, Some(state.clone()));
        }
    }

    /// Record that a compiler read other bytes at `path` than this preparation did.
    pub fn replaced(&self, path: &Path) {
        self.lock().insert(path.into(), Seen::Several);
    }

    /// Record the state of `path` now as an output that each run of the project writes again.
    /// `written` tells whether the file still holds that output. A later edit records no state.
    pub fn expect(&self, path: &Path, written: impl FnOnce() -> bool) {
        if let Ok(state) = self.files.state(path)
            && written()
            && self.files.state(path).is_ok_and(|now| now == state)
        {
            let mut expected = self.expected.lock().unwrap_or_else(|e| e.into_inner());
            expected.insert(path.into(), state);
        }
    }

    /// Whether `path` still has the state of such an output.
    pub fn expected(&self, path: &Path) -> bool {
        let expected = self.expected.lock().unwrap_or_else(|e| e.into_inner());
        let expected = expected.get(path);
        expected.is_some_and(|state| self.files.state(path).is_ok_and(|now| now == *state))
    }

    /// Whether `path` does not have the recorded state now, or is a followed link with another
    /// target. A path without a record and a failed read of the state give no change.
    pub fn changed(&self, path: &Path) -> bool {
        if self.links.get().is_some_and(|links| links.moved(path)) {
            return true;
        }
        let recorded = match self.lock().get(path) {
            Some(Seen::State(state)) => state.clone(),
            Some(Seen::Several) => return true,
            None => return false,
        };
        self.files
            .state(path)
            .is_ok_and(|current| current != recorded)
    }

    /// Whether `path` holds a file that nothing wrote since this preparation started.
    pub fn settled(&self, path: &Path) -> bool {
        let started = self.started.duration_since(UNIX_EPOCH);
        let started = started.map_or(0, |elapsed| elapsed.as_nanos() as i128);
        let state = self.files.state(path).ok().flatten();
        state
            .and_then(|state| state.modified())
            .is_some_and(|modified| modified < started)
    }

    fn record(&self, path: &Path, state: Option<FileState>) {
        match self.lock().entry(path.into()) {
            Entry::Vacant(entry) => {
                entry.insert(Seen::State(state));
            }
            Entry::Occupied(mut entry) => {
                if !matches!(entry.get(), Seen::State(first) if *first == state) {
                    entry.insert(Seen::Several);
                }
            }
        }
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<PathBuf, Seen>> {
        self.seen.lock().unwrap_or_else(|error| error.into_inner())
    }
}

#[cfg(test)]
#[path = "_tests_/read_states_tests.rs"]
mod read_states_tests;
