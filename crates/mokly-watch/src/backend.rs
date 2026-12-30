//! Batched native registrations behind an injectable boundary.

use std::collections::{BTreeMap, BTreeSet};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::SystemTime;

use mokly_source_interface::tree::{FileKind, SourceTree};
use notify::{PathOp, RecommendedWatcher, UpdatePathsError, Watcher};

use crate::error::{Error, Result};
use crate::shared_watch::{SharedEvents, SharedPaths, SharedWatch};

/// Receives platform events without filesystem access on the native callback.
pub trait NativeEvents: Send + Sync {
    /// Record a notification or observer failure.
    fn send(&self, event: notify::Result<notify::Event>);
}

/// A batch in which an operation failed.
#[derive(Debug)]
pub struct PartialUpdate {
    /// The additions that have a watch, and the removals that still have one.
    pub attached: BTreeSet<PathBuf>,
    /// The first failure.
    pub error: Error,
}

/// The additions of a batch that still exist and have a watch.
pub type Attachment = std::result::Result<BTreeSet<PathBuf>, PartialUpdate>;

/// One native handle, updated once per directory batch.
#[cfg_attr(test, unimock::unimock(api = DirectoryWatchMock))]
pub trait DirectoryWatch: Send {
    /// Apply removals and additions.
    fn update(&mut self, add: &BTreeSet<PathBuf>, remove: &BTreeSet<PathBuf>) -> Attachment;
    /// Whether the watch of `path` still tells of the directory that is there now. A watch can
    /// stay with a directory that left, or with the old target of a link. A watch whose directory
    /// is not known counts as current, so that no save is lost.
    fn current(&self, path: &Path) -> bool;
}

/// Native handle construction belongs to the composition root.
#[cfg_attr(test, unimock::unimock(api = WatchFactoryMock))]
pub trait WatchFactory: Send + Sync {
    /// Create one handle with a durable notification sink.
    fn create(&self, events: Arc<dyn NativeEvents>) -> Result<Box<dyn DirectoryWatch>>;
}

/// Platform notify adapter.
pub struct NotifyFactory {
    /// Source projection checks directory disappearance after a platform error.
    pub tree: Arc<dyn SourceTree>,
}
struct NotifyWatch {
    watcher: Box<dyn PathUpdates>,
    attached: BTreeSet<PathBuf>,
    /// The identity of the directory that got the watch of each path.
    identities: BTreeMap<PathBuf, Identity>,
    tree: Arc<dyn SourceTree>,
    /// Whether each watch covers the directories below it. FSEvents reports a whole tree for each
    /// path, and it fails above about a tenth of the files that a process may open. `notify` gives
    /// it only the paths that no other watch covers.
    recursive: bool,
}

#[cfg_attr(test, unimock::unimock(api = PathUpdatesMock))]
trait PathUpdates: Send {
    fn apply(&mut self, operations: Vec<PathOp>) -> std::result::Result<(), Box<UpdatePathsError>>;
}

impl PathUpdates for RecommendedWatcher {
    fn apply(&mut self, operations: Vec<PathOp>) -> std::result::Result<(), Box<UpdatePathsError>> {
        Ok(self.update_paths(operations)?)
    }
}

impl WatchFactory for NotifyFactory {
    fn create(&self, events: Arc<dyn NativeEvents>) -> Result<Box<dyn DirectoryWatch>> {
        if !cfg!(target_os = "macos") {
            return self.handle(events, false);
        }
        let paths = Arc::new(SharedPaths::default());
        let shared = SharedEvents {
            paths: paths.clone(),
            events,
        };
        Ok(Box::new(SharedWatch {
            watch: self.handle(Arc::new(shared), true)?,
            paths,
            targets: BTreeMap::new(),
            registered: BTreeSet::new(),
            tree: self.tree.clone(),
        }))
    }
}

impl NotifyFactory {
    fn handle(
        &self,
        events: Arc<dyn NativeEvents>,
        recursive: bool,
    ) -> Result<Box<dyn DirectoryWatch>> {
        match notify::recommended_watcher(move |event| events.send(event)) {
            Ok(watcher) => Ok(Box::new(NotifyWatch {
                watcher: Box::new(watcher),
                attached: BTreeSet::new(),
                identities: BTreeMap::new(),
                tree: self.tree.clone(),
                recursive,
            })),
            Err(source) => Err(Error::Observer { source }),
        }
    }
}

impl DirectoryWatch for NotifyWatch {
    fn update(&mut self, add: &BTreeSet<PathBuf>, remove: &BTreeSet<PathBuf>) -> Attachment {
        let mut operations = Vec::new();
        let mut outcome = Outcome::default();
        for path in remove {
            if self.attached.contains(path) {
                operations.push(Operation::Remove(path.clone()));
            }
        }
        if self.recursive {
            // The removal of a tree first would give each path below it to the platform.
            operations.reverse();
        }
        for path in add {
            if self.attached.contains(path) && !remove.contains(path) {
                outcome.attached.insert(path.clone());
            } else {
                operations.push(Operation::Add(path.clone()));
            }
        }
        self.apply(operations, &mut outcome);
        let returned = std::mem::take(&mut outcome.vanished)
            .into_iter()
            .filter(|path| is_directory(self.tree.as_ref(), path))
            .map(Operation::Add)
            .collect();
        self.apply(returned, &mut outcome);
        let Outcome {
            attached, error, ..
        } = outcome;
        match error {
            Some(error) => Err(PartialUpdate {
                attached: &attached | &(remove & &self.attached),
                error,
            }),
            None => Ok(attached),
        }
    }

    fn current(&self, path: &Path) -> bool {
        let watched = self.identities.get(path);
        watched
            .zip(identity(path).as_ref())
            .is_none_or(|(watched, now)| watched == now)
    }
}

/// The device and the number of a directory. The number alone can come back, so the birth time is
/// a part too where the file system keeps one.
#[cfg(unix)]
type Identity = (u64, u64, Option<SystemTime>);
/// The real path and the birth time of a directory. Windows gives its number only for an open
/// handle.
#[cfg(not(unix))]
type Identity = (PathBuf, Option<SystemTime>);

/// The identity of the directory at `path`, behind each link.
fn identity(path: &Path) -> Option<Identity> {
    let metadata = std::fs::metadata(path).ok()?;
    let born = metadata.created().ok();
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        Some((metadata.dev(), metadata.ino(), born))
    }
    #[cfg(not(unix))]
    Some((std::fs::canonicalize(path).ok()?, born))
}

/// What the operations of one update did.
#[derive(Default)]
struct Outcome {
    attached: BTreeSet<PathBuf>,
    vanished: Vec<PathBuf>,
    error: Option<Error>,
}

enum Operation {
    Add(PathBuf),
    Remove(PathBuf),
}

impl NotifyWatch {
    fn path_op(&self, operation: &Operation) -> PathOp {
        match operation {
            Operation::Add(path) if self.recursive => PathOp::watch_recursive(path.clone()),
            Operation::Add(path) => PathOp::watch_non_recursive(path.clone()),
            Operation::Remove(path) => PathOp::unwatch(path.clone()),
        }
    }

    /// Send the operations, and go on after each one that fails.
    fn apply(&mut self, mut operations: Vec<Operation>, outcome: &mut Outcome) {
        while !operations.is_empty() {
            let batch = operations
                .iter()
                .map(|operation| self.path_op(operation))
                .collect();
            match self.watcher.apply(batch) {
                Ok(()) => {
                    for operation in operations.drain(..) {
                        self.applied(operation, outcome);
                    }
                }
                Err(update) => {
                    let update = *update;
                    if update.origin.is_none() {
                        outcome.error.get_or_insert(Error::Observer {
                            source: update.source,
                        });
                        return;
                    }
                    let applied = operations.len().saturating_sub(update.remaining.len() + 1);
                    for operation in operations.drain(..applied) {
                        self.applied(operation, outcome);
                    }
                    self.failed(operations.remove(0), update.source, outcome);
                }
            }
        }
    }

    fn applied(&mut self, operation: Operation, outcome: &mut Outcome) {
        match operation {
            Operation::Add(path) => {
                match identity(&path) {
                    Some(identity) => self.identities.insert(path.clone(), identity),
                    None => self.identities.remove(&path),
                };
                self.attached.insert(path.clone());
                outcome.attached.insert(path);
            }
            Operation::Remove(path) => {
                self.attached.remove(&path);
            }
        }
    }

    fn failed(&mut self, operation: Operation, source: notify::Error, outcome: &mut Outcome) {
        match operation {
            Operation::Remove(path)
                if matches!(
                    source.kind,
                    notify::ErrorKind::WatchNotFound | notify::ErrorKind::PathNotFound
                ) =>
            {
                self.attached.remove(&path);
            }
            Operation::Add(path) if vanished(&source, self.tree.as_ref(), &path) => {
                outcome.vanished.push(path);
            }
            _ => {
                outcome.error.get_or_insert(Error::Observer { source });
            }
        }
    }
}

fn vanished(error: &notify::Error, tree: &dyn SourceTree, path: &Path) -> bool {
    matches!(&error.kind, notify::ErrorKind::PathNotFound)
        || matches!(&error.kind, notify::ErrorKind::Io(source) if matches!(source.kind(), io::ErrorKind::NotFound | io::ErrorKind::NotADirectory))
        || matches!(tree.project(path), Ok(node) if node.as_ref().is_none_or(|node| node.kind != FileKind::Directory))
}

pub(crate) fn is_directory(tree: &dyn SourceTree, path: &Path) -> bool {
    matches!(tree.project(path), Ok(Some(node)) if node.kind == FileKind::Directory)
}

#[cfg(test)]
#[path = "_tests_/backend_tests.rs"]
mod backend_tests;

#[cfg(test)]
#[path = "_tests_/backend_update_tests.rs"]
mod backend_update_tests;
