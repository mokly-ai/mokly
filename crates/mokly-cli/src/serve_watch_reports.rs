//! The folders that the plugins of a failed stylesheet reported join the watch after its failure,
//! so a save during the failed preparation gave no event.

use std::collections::BTreeSet;
use std::path::PathBuf;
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

/// The changes directly in `directories` since `started`. A saved file that an input pattern takes
/// gives its own event. Another new, moved, or removed entry gives one of its directory, because a
/// moved file keeps its time and a removed one has none. Without a change there is no event, so a
/// plugin that reports two folders in turn starts no next attempt.
pub(super) fn changed(
    directories: &BTreeSet<PathBuf>,
    plan: &Plan,
    started: SystemTime,
    files: &dyn Observers,
) -> Vec<Event> {
    let now = files.now();
    let recent = |time: SystemTime| earliest(started, time) <= time && time <= now;
    let real = |path: &&PathBuf| matches!(files.identity(path), Ok(Some(real)) if real == **path);
    let changed = |directory: &PathBuf| {
        let names = files.names(directory).unwrap_or_default();
        let paths = names.iter().map(|name| directory.join(name));
        let saved: Vec<_> = paths
            .filter(|path| files.modified(path).is_some_and(recent))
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
    directories.iter().filter(real).flat_map(changed).collect()
}

#[cfg(test)]
#[path = "_tests_/serve_watch_reports_tests.rs"]
mod serve_watch_reports_tests;
