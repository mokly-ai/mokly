//! A factory that tells a test which events the observer already has.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use mokly_watch::backend::{DirectoryWatch, NativeEvents, WatchFactory};
use mokly_watch::error::Result;

/// The paths of the events that the observer received.
#[derive(Default)]
pub struct Delivered {
    paths: Mutex<BTreeSet<PathBuf>>,
    arrived: Condvar,
}

impl Delivered {
    /// Runs `change`, and blocks until the observer received a new event of `path`.
    pub fn after(&self, path: &Path, change: impl FnOnce()) {
        self.paths.lock().unwrap().clear();
        change();
        self.wait(path);
    }

    /// Blocks until the observer received an event of `path`.
    pub fn wait(&self, path: &Path) {
        let paths = self.paths.lock().unwrap();
        let limit = Duration::from_secs(15);
        let (paths, _) = self
            .arrived
            .wait_timeout_while(paths, limit, |paths| !paths.contains(path))
            .unwrap();
        assert!(paths.contains(path), "{path:?} {paths:?}");
    }
}

/// Records each event of the handles of `factory`.
pub struct RecordedFactory {
    pub factory: Arc<dyn WatchFactory>,
    pub delivered: Arc<Delivered>,
}

struct Recorder {
    events: Arc<dyn NativeEvents>,
    delivered: Arc<Delivered>,
}

impl WatchFactory for RecordedFactory {
    fn create(&self, events: Arc<dyn NativeEvents>) -> Result<Box<dyn DirectoryWatch>> {
        self.factory.create(Arc::new(Recorder {
            events,
            delivered: self.delivered.clone(),
        }))
    }
}

impl NativeEvents for Recorder {
    fn send(&self, event: notify::Result<notify::Event>) {
        let paths = event.iter().flat_map(|event| event.paths.clone());
        let paths: Vec<_> = paths.collect();
        self.events.send(event);
        let delivered = self.delivered.paths.lock();
        delivered.unwrap_or_else(|e| e.into_inner()).extend(paths);
        self.delivered.arrived.notify_all();
    }
}
