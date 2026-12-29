//! The folders that the plugins of a failed stylesheet reported join the watch after its failure,
//! so a save during the failed preparation gave no event.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use mokly_css::dependencies::DirectoryDependency;
use mokly_watch::event::{Event, Kind};
use mokly_watch::observer::Observer;
use mokly_watch::plan::Plan;

use crate::serve_watch_files::{Observers, earliest};

/// The directories at and below the `reported` folders that `observer` does not watch yet.
pub(super) fn unwatched(
    reported: &BTreeSet<DirectoryDependency>,
    plan: &Plan,
    observer: &dyn Observer,
) -> BTreeSet<PathBuf> {
    if reported.is_empty() {
        return BTreeSet::new();
    }
    let folders = reported.iter();
    let folders: BTreeSet<_> = folders
        .map(|folder| plan.repository.join(&folder.path))
        .collect();
    let mut directories = observer.missing(plan);
    directories.retain(|path| path.ancestors().any(|above| folders.contains(above)));
    directories
}

/// The `reported` folders and the folders above them whose place `observer` does not watch yet. The
/// path of a folder behind a link is left out, because its real path is reported too.
pub(super) fn unseen(
    reported: &BTreeSet<DirectoryDependency>,
    plan: &Plan,
    observer: &dyn Observer,
    files: &dyn Observers,
) -> BTreeSet<PathBuf> {
    let mut places = BTreeSet::new();
    for folder in reported {
        let path = plan.repository.join(&folder.path);
        let folders = path.ancestors();
        let inside =
            |path: &&Path| **path != *plan.repository && path.starts_with(&plan.repository);
        places.extend(folders.take_while(inside).map(Path::to_owned));
    }
    places.retain(|path| {
        path.parent()
            .is_some_and(|parent| !observer.observes(parent) && real(parent, files))
    });
    places
}

/// The `places` where another folder or link stands since `started`. A move gives the entry a new
/// change time and its folder a new modification time. A new mode gives only the first, and
/// another entry beside it only the second.
pub(super) fn replaced(
    places: &BTreeSet<PathBuf>,
    started: SystemTime,
    files: &dyn Observers,
) -> Vec<PathBuf> {
    let now = files.now();
    let recent = |time: SystemTime| earliest(started, time) <= time && time <= now;
    let moved = |path: &&PathBuf| {
        files.placed(path).is_some_and(recent) && files.renamed(path).is_some_and(recent)
    };
    places.iter().filter(moved).cloned().collect()
}

/// The changes directly in `directories` since `started`. A saved file that an input pattern takes
/// gives its own event. Without one, new names give an event of their directory, because a removed
/// file has no time. Without a change there is no event, so a plugin that reports two folders in
/// turn starts no next attempt.
pub(super) fn changed(
    directories: &BTreeSet<PathBuf>,
    plan: &Plan,
    started: SystemTime,
    files: &dyn Observers,
) -> Vec<Event> {
    let now = files.now();
    let recent = |time: SystemTime| earliest(started, time) <= time && time <= now;
    let changed = |directory: &PathBuf| {
        let names = files.names(directory).unwrap_or_default();
        let paths = names.iter().map(|name| directory.join(name));
        let saved: Vec<_> = paths
            .filter(|path| files.saved(path).is_some_and(recent))
            .map(|path| Event::new(path, Kind::File))
            .filter(|event| plan.classify(event).is_some())
            .collect();
        let entry = directory.join("entry");
        let moved = || files.renamed(&entry).is_some_and(recent);
        if saved.is_empty() && moved() {
            return vec![Event::new(directory.clone(), Kind::Directory)];
        }
        saved
    };
    let directories = directories.iter().filter(|path| real(path, files));
    directories.flat_map(changed).collect()
}

/// Whether `path` exists and leads through no link.
fn real(path: &Path, files: &dyn Observers) -> bool {
    matches!(files.identity(path), Ok(Some(real)) if real == path)
}

#[cfg(test)]
#[path = "_tests_/serve_watch_reports_tests.rs"]
mod serve_watch_reports_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_placed_tests.rs"]
mod serve_watch_placed_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_replaced_tests.rs"]
mod serve_watch_replaced_tests;
