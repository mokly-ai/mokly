//! Batched native registrations behind an injectable boundary.

use std::collections::{BTreeMap, BTreeSet};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;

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
    tree: Arc<dyn SourceTree>,
    /// Whether a watch covers every attached directory below it. FSEvents reports a whole tree for
    /// each path, and it fails above about a tenth of the files that a process may open.
    join_trees: bool,
    /// The attached directories whose watch covers a tree.
    trees: BTreeSet<PathBuf>,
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
            tree: self.tree.clone(),
        }))
    }
}

impl NotifyFactory {
    fn handle(
        &self,
        events: Arc<dyn NativeEvents>,
        join_trees: bool,
    ) -> Result<Box<dyn DirectoryWatch>> {
        match notify::recommended_watcher(move |event| events.send(event)) {
            Ok(watcher) => Ok(Box::new(NotifyWatch {
                watcher: Box::new(watcher),
                attached: BTreeSet::new(),
                tree: self.tree.clone(),
                trees: BTreeSet::new(),
                join_trees,
            })),
            Err(source) => Err(Error::Observer { source }),
        }
    }
}

impl DirectoryWatch for NotifyWatch {
    fn update(&mut self, add: &BTreeSet<PathBuf>, remove: &BTreeSet<PathBuf>) -> Attachment {
        let mut operations = self.new_trees(add, remove);
        let mut outcome = Outcome::default();
        for path in remove {
            if self.attached.contains(path) {
                operations.push(Operation::Remove(path.clone()));
            }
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
    /// Let the watch of the path cover every directory below it.
    Tree(PathBuf),
}

impl NotifyWatch {
    /// Let each directory with no attached directory above it cover a tree. The operations change
    /// the watches of attached directories. They go first, so a removal uncovers no directory.
    fn new_trees(&mut self, add: &BTreeSet<PathBuf>, remove: &BTreeSet<PathBuf>) -> Vec<Operation> {
        let mut operations = Vec::new();
        if !self.join_trees {
            return operations;
        }
        let kept = &self.attached - remove;
        self.trees = &self.trees & &kept;
        let mut top: Option<&Path> = None;
        for path in &(&kept | add) {
            if top.is_some_and(|top| path.starts_with(top)) {
                continue;
            }
            top = Some(path);
            if self.trees.insert(path.clone()) && kept.contains(path) {
                operations.push(Operation::Tree(path.clone()));
            }
        }
        operations
    }

    fn path_op(&self, operation: &Operation) -> PathOp {
        match operation {
            Operation::Add(path) if !self.trees.contains(path) => {
                PathOp::watch_non_recursive(path.clone())
            }
            Operation::Add(path) | Operation::Tree(path) => PathOp::watch_recursive(path.clone()),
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
                self.attached.insert(path.clone());
                outcome.attached.insert(path);
            }
            Operation::Remove(path) => {
                self.attached.remove(&path);
            }
            Operation::Tree(_) => {}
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
            Operation::Tree(path) => {
                self.trees.remove(&path);
                if !vanished(&source, self.tree.as_ref(), &path) {
                    outcome.error.get_or_insert(Error::Observer { source });
                }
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

fn is_directory(tree: &dyn SourceTree, path: &Path) -> bool {
    matches!(tree.project(path), Ok(Some(node)) if node.kind == FileKind::Directory)
}

#[cfg(test)]
#[path = "_tests_/backend_tests.rs"]
mod backend_tests;

#[cfg(test)]
#[path = "_tests_/backend_update_tests.rs"]
mod backend_update_tests;
