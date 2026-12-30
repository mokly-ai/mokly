//! Injected filesystem observation and a lossless path-coalesced inbox.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use async_trait::async_trait;
use tokio::sync::Notify;

use crate::error::{Error, Result};
use crate::event::Event;
use crate::plan::Plan;

/// An attached observer owns every native watch until close or drop.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ObserverMock))]
#[async_trait]
pub trait Observer: Send + Sync {
    /// Attach a replacement plan before the caller adopts its catalogue.
    fn replace(&self, plan: &Plan) -> Result<()>;
    /// Attach non-denied directories created under the active roots.
    fn rescan(&self, plan: &Plan) -> Result<()>;
    /// Attach these directories too, but only for a move that a later change hid. The platform names
    /// no reason for this scan, so each event of a directory that only it finds is `Recovered`.
    fn recover(&self, plan: &Plan) -> Result<()>;
    /// Whether this observer already watches every directory that the roots of `plan`
    /// need, also without a recovery. A failed directory walk and a closed observer report `false`.
    fn covers(&self, plan: &Plan) -> bool;
    /// The directories that the roots of `plan` need and that this observer does not watch. A
    /// failed directory walk gives none.
    fn missing(&self, plan: &Plan) -> BTreeSet<PathBuf>;
    /// Whether this observer watches `directory` itself, so a change of a direct child
    /// produces an event. A closed observer watches nothing, and a directory that only `recover`
    /// found does not count.
    fn observes(&self, directory: &Path) -> bool;
    /// Wait for at least one pending event without consuming it.
    async fn changed(&self);
    /// Drain the latest descriptor per path and each observer error.
    fn take(&self) -> Vec<Result<Event>>;
    /// Preserve buffered notifications while a ready candidate replaces its predecessor.
    fn replay(&self, events: Vec<Result<Event>>);
    /// Stop observation and discard pending notifications.
    fn close(&self);
}

#[derive(Default)]
pub(crate) struct Inbox {
    events: Mutex<BTreeMap<PathBuf, Event>>,
    errors: Mutex<Vec<Error>>,
    ready: Notify,
}

impl Inbox {
    pub(crate) fn send(&self, event: Result<Event>) {
        match event {
            Ok(mut event) => {
                let mut events = self.events.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(earlier) = events.get(&event.path) {
                    event = event.after(earlier);
                }
                events.insert(event.path.clone(), event);
            }
            Err(error) => self
                .errors
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .push(error),
        }
        self.ready.notify_one();
    }
    /// Drop the pending events that only the ended watches of `rejected` directories reported. A
    /// watch names the entries of its directory, and it can name the directory itself. So an event
    /// of one of the `watched` directories stays.
    pub(crate) fn forget(&self, rejected: &BTreeSet<PathBuf>, watched: &BTreeSet<PathBuf>) {
        let mut events = self.events.lock().unwrap_or_else(|e| e.into_inner());
        events.retain(|path, _| {
            let parent = path.parent();
            watched.contains(path) || !parent.is_some_and(|parent| rejected.contains(parent))
        });
    }
    pub(crate) async fn changed(&self) {
        let ready = self.ready.notified();
        if self
            .events
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .is_empty()
            && self
                .errors
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .is_empty()
        {
            ready.await;
        }
    }
    pub(crate) fn take(&self) -> Vec<Result<Event>> {
        let events = std::mem::take(&mut *self.events.lock().unwrap_or_else(|e| e.into_inner()));
        let errors = std::mem::take(&mut *self.errors.lock().unwrap_or_else(|e| e.into_inner()));
        events
            .into_values()
            .map(Ok)
            .chain(errors.into_iter().map(Err))
            .collect()
    }
}
