//! One watch for each real directory, shared by every path that leads to it.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::Bound;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_source_interface::tree::{FileKind, SourceTree};
use notify::EventKind;
use notify::event::{CreateKind, ModifyKind, RemoveKind};

use crate::backend::{Attachment, DirectoryWatch, NativeEvents, PartialUpdate};

/// The attached paths of each real directory.
#[derive(Default)]
pub(crate) struct SharedPaths(Mutex<BTreeMap<PathBuf, BTreeSet<PathBuf>>>);

impl SharedPaths {
    fn set(&self, targets: &BTreeMap<PathBuf, PathBuf>) {
        let mut paths: BTreeMap<_, BTreeSet<_>> = BTreeMap::new();
        for (path, real) in targets {
            paths.entry(real.clone()).or_default().insert(path.clone());
        }
        *self.0.lock().unwrap_or_else(|error| error.into_inner()) = paths;
    }

    /// Each name of `changed` as an attached directory or directly in one.
    fn names(&self, changed: &Path) -> BTreeSet<PathBuf> {
        let paths = self.0.lock().unwrap_or_else(|error| error.into_inner());
        let mut names = paths.get(changed).cloned().unwrap_or_default();
        if let (Some(parent), Some(name)) = (changed.parent(), changed.file_name())
            && let Some(parents) = paths.get(parent)
        {
            names.extend(parents.iter().map(|path| path.join(name)));
        }
        names
    }

    /// The attached directories below `moved`.
    fn below(&self, moved: &Path) -> BTreeSet<PathBuf> {
        let paths = self.0.lock().unwrap_or_else(|error| error.into_inner());
        paths
            .range::<Path, _>((Bound::Excluded(moved), Bound::Unbounded))
            .take_while(|(real, _)| real.starts_with(moved))
            .flat_map(|(_, names)| names.iter().cloned())
            .collect()
    }
}

/// Reports each event of an attached directory under every path that leads to it. The watch of
/// a tree also covers directories that are not attached, and their events end here. The platform
/// names only the highest directory of a move, so the attached ones below it are added.
pub(crate) struct SharedEvents {
    pub(crate) paths: Arc<SharedPaths>,
    pub(crate) events: Arc<dyn NativeEvents>,
}

impl NativeEvents for SharedEvents {
    fn send(&self, event: notify::Result<notify::Event>) {
        let mut event = match event {
            Ok(event) if !event.need_rescan() && !event.paths.is_empty() => event,
            other => return self.events.send(other),
        };
        let mut names: BTreeSet<_> = event
            .paths
            .iter()
            .flat_map(|path| self.paths.names(path))
            .collect();
        if matches!(
            event.kind,
            EventKind::Create(CreateKind::Folder)
                | EventKind::Remove(RemoveKind::Folder)
                | EventKind::Modify(ModifyKind::Name(_))
        ) {
            names.extend(event.paths.iter().flat_map(|path| self.paths.below(path)));
        }
        if !names.is_empty() {
            event.paths = names.into_iter().collect();
            self.events.send(Ok(event));
        }
    }
}

/// Registers real directories in `watch`. A platform that keeps one watch for each of them then
/// loses no path of a directory, and a removal ends the watch that its addition made.
pub(crate) struct SharedWatch {
    pub(crate) watch: Box<dyn DirectoryWatch>,
    pub(crate) paths: Arc<SharedPaths>,
    /// The real directory of each attached path.
    pub(crate) targets: BTreeMap<PathBuf, PathBuf>,
    /// The real directories that have a watch, also after a removal that failed.
    pub(crate) registered: BTreeSet<PathBuf>,
    pub(crate) tree: Arc<dyn SourceTree>,
}

impl SharedWatch {
    fn real(&self, path: &Path) -> PathBuf {
        match self.tree.project(path) {
            Ok(Some(node)) if node.kind == FileKind::Directory => node.identity,
            _ => path.to_owned(),
        }
    }

    fn register(&mut self, add: &BTreeSet<PathBuf>, remove: &BTreeSet<PathBuf>) -> Attachment {
        let mut targets = self.targets.clone();
        targets.retain(|path, _| !remove.contains(path));
        let used: BTreeSet<_> = targets.values().cloned().collect();
        for path in add {
            if !targets.contains_key(path) {
                targets.insert(path.clone(), self.real(path));
            }
        }
        let needed: BTreeSet<_> = targets.values().cloned().collect();
        // Another directory can stand at the path of a watch that no path used until now.
        let renewed = &(&needed - &used) & &self.registered;
        // The platform follows a link at the path of a removal, and would look for the watch of
        // its target. The unused watch of that path stays until the link is gone.
        let mut ended = &self.registered - &needed;
        ended.retain(|path| self.real(path) == *path);
        ended.extend(renewed.iter().cloned());
        self.paths.set(&targets);
        let new = &(&needed - &self.registered) | &renewed;
        let (watched, error) = match self.watch.update(&new, &ended) {
            Ok(attached) => (attached, None),
            Err(partial) => (partial.attached, Some(partial.error)),
        };
        self.registered = &(&self.registered - &ended) | &watched;
        targets.retain(|_, real| self.registered.contains(real));
        self.paths.set(&targets);
        self.targets = targets;
        let attached = add
            .iter()
            .filter(|path| self.targets.contains_key(*path))
            .cloned()
            .collect();
        match error {
            Some(error) => Err(PartialUpdate { attached, error }),
            None => Ok(attached),
        }
    }
}

impl DirectoryWatch for SharedWatch {
    fn update(&mut self, add: &BTreeSet<PathBuf>, remove: &BTreeSet<PathBuf>) -> Attachment {
        let first = self.register(add, remove);
        let mut moved = add.clone();
        moved.retain(|path| {
            let target = self.targets.get(path);
            target.is_some_and(|target| self.real(path) != *target)
        });
        if moved.is_empty() {
            return first;
        }
        // A link changed during the registration, so the watch is not on the current target.
        let second = self.register(&moved, &moved);
        let (mut attached, error) = match first {
            Ok(attached) => (attached, None),
            Err(partial) => (partial.attached, Some(partial.error)),
        };
        attached.retain(|path| !moved.contains(path));
        let error = match second {
            Ok(paths) => {
                attached.extend(paths);
                error
            }
            Err(partial) => {
                attached.extend(partial.attached);
                error.or(Some(partial.error))
            }
        };
        match error {
            Some(error) => Err(PartialUpdate { attached, error }),
            None => Ok(attached),
        }
    }

    /// The platform watches paths, so only another target of a link leaves the watch behind.
    fn current(&self, path: &Path) -> bool {
        self.targets
            .get(path)
            .is_some_and(|target| self.real(path) == *target)
    }
}

#[cfg(test)]
#[path = "_tests_/shared_watch_tests.rs"]
mod shared_watch_tests;
