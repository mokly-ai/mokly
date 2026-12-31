//! Native observer creation, file times, and the files that changed during a preparation.

use std::collections::BTreeSet;
use std::fs;
use std::io::ErrorKind;
#[cfg(unix)]
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_server::error::Result;
use mokly_source_interface::error::Result as SourceResult;
use mokly_source_interface::names;
use mokly_source_interface::read_states::{FileState, FileStates};
use mokly_source_interface::tree::{FileKind, SourceTree};
use mokly_watch::event::{Event, Kind};
use mokly_watch::native::NativeObserver;
use mokly_watch::observer::Observer;
use mokly_watch::plan::{Entry, Plan};

use crate::serve_main_content::folder_identity;
use crate::serve_watch::watch_result;
use crate::serve_watch_plan::Coverage;
use crate::serve_watch_ways;

/// The kernel stamps writes from a coarse clock, so a change this close before the start
/// still counts.
const MARGIN: Duration = Duration::from_millis(100);
/// File systems that keep whole seconds round a write down by up to this much.
const WHOLE_SECOND_MARGIN: Duration = Duration::from_secs(2);

/// Native observers, the wall clock, and file modification times behind one boundary.
#[cfg_attr(test, unimock::unimock(api = ObserversMock))]
pub(super) trait Observers: Send + Sync {
    /// Attach a native observer for every target of `plan`.
    fn attach(&self, plan: &Plan) -> Result<Arc<dyn Observer>>;
    /// The current wall-clock time, compared with file modification times only.
    fn now(&self) -> SystemTime;
    /// The modification time of a regular file, or `None` for any other path.
    fn modified(&self, path: &Path) -> Option<SystemTime>;
    /// The time of the last change of the regular file at `path`, or `None` for a link and for any
    /// other path. Unix gives the change time, and Windows the modification time.
    fn saved(&self, path: &Path) -> Option<SystemTime>;
    /// The time of the last change at `path`: the later time of the path and of its nearest folder,
    /// which a new, moved, or removed file changes too. Unix gives the change time, which no
    /// program can set, and Windows the modification time.
    fn touched(&self, path: &Path) -> Option<SystemTime>;
    /// The time when an entry of the folder of `path` last appeared, left, or got another name. A
    /// moved folder keeps its own time, so that time tells nothing about the move.
    fn renamed(&self, path: &Path) -> Option<SystemTime>;
    /// The time when the entry at `path` itself last changed or moved. Windows gives `renamed`.
    fn placed(&self, path: &Path) -> Option<SystemTime>;
    /// The path with every symbolic link resolved, or `None` for an absent path.
    fn identity(&self, path: &Path) -> SourceResult<Option<PathBuf>>;
    /// The target of the link at `path` as it is written, also when it leads nowhere.
    fn link(&self, path: &Path) -> Option<PathBuf>;
    /// The identity of the folder that `path` leads to, an empty text for nothing, else `None`.
    fn folder(&self, path: &Path) -> Option<String>;
    /// The names directly in the real directory `path`, without its folders, as the sidecar
    /// records them. An absent directory has none.
    fn names(&self, path: &Path) -> SourceResult<BTreeSet<String>>;
    /// What is at `path` for the lookup of a template import. A failed read gives nothing.
    fn entry(&self, path: &Path) -> Entry;
    /// The names directly in the directory `path`, with its folders. An absent directory has none.
    fn entries(&self, path: &Path) -> SourceResult<BTreeSet<String>>;
    /// Whether `path` has `state` and the content of `digest`, or is absent when `state` is none.
    fn holds(&self, path: &Path, state: Option<&FileState>, digest: Option<&str>) -> bool;
    /// Whether `path` is a directory or a link, or lies behind a link now, so that a way to a
    /// folder that ended at `path` can lead on.
    fn leads_on(&self, path: &Path) -> bool;
}

pub(super) struct NativeObservers(pub(super) Arc<dyn SourceTree>);
impl Observers for NativeObservers {
    fn attach(&self, plan: &Plan) -> Result<Arc<dyn Observer>> {
        Ok(Arc::new(watch_result(NativeObserver::new(
            self.0.clone(),
            plan,
        ))?))
    }
    fn now(&self) -> SystemTime {
        SystemTime::now()
    }
    fn modified(&self, path: &Path) -> Option<SystemTime> {
        let metadata = fs::metadata(path).ok()?;
        if !metadata.is_file() {
            return None;
        }
        metadata.modified().ok()
    }
    fn saved(&self, path: &Path) -> Option<SystemTime> {
        let entry = fs::symlink_metadata(path).ok()?;
        entry.is_file().then(|| change_time(&entry)).flatten()
    }
    fn touched(&self, path: &Path) -> Option<SystemTime> {
        let changed = |path: &Path| change_time(&fs::metadata(path).ok()?);
        let folder = path.ancestors().skip(1).find_map(changed);
        changed(path).max(folder)
    }
    fn renamed(&self, path: &Path) -> Option<SystemTime> {
        fs::metadata(path.parent()?).ok()?.modified().ok()
    }
    fn placed(&self, path: &Path) -> Option<SystemTime> {
        let own = change_time(&fs::symlink_metadata(path).ok()?).filter(|_| cfg!(unix));
        own.or_else(|| self.renamed(path))
    }
    fn identity(&self, path: &Path) -> SourceResult<Option<PathBuf>> {
        Ok(self.0.project(path)?.map(|node| node.identity))
    }
    fn link(&self, path: &Path) -> Option<PathBuf> {
        let target = fs::read_link(path).ok()?;
        Some(dunce::simplified(&target).to_owned())
    }
    fn folder(&self, path: &Path) -> Option<String> {
        folder_identity(path)
    }
    fn names(&self, path: &Path) -> SourceResult<BTreeSet<String>> {
        names::files(self.0.as_ref(), path)
    }
    fn entry(&self, path: &Path) -> Entry {
        let Ok(Some(node)) = self.0.project(path) else {
            return Entry::default();
        };
        Entry {
            file: node.kind != FileKind::Directory,
            folder: node.lexical_kind == FileKind::Directory,
        }
    }
    fn entries(&self, path: &Path) -> SourceResult<BTreeSet<String>> {
        match self.0.children(path) {
            Err(error) if error.is_vanished() => Ok(BTreeSet::new()),
            children => Ok(children?.into_iter().map(|child| child.name).collect()),
        }
    }
    fn holds(&self, path: &Path, state: Option<&FileState>, digest: Option<&str>) -> bool {
        if state.is_none() {
            let absent = [ErrorKind::NotFound, ErrorKind::NotADirectory];
            return fs::symlink_metadata(path).is_err_and(|error| absent.contains(&error.kind()));
        }
        let content = || {
            let file = self.0.project(path).ok().flatten();
            file.and_then(|file| self.0.digest_unretained(&file.identity).ok())
        };
        WorkingTree
            .state(path)
            .is_ok_and(|now| now.as_ref() == state)
            && content().as_deref() == digest
    }
    fn leads_on(&self, path: &Path) -> bool {
        let link = |path: &Path| fs::symlink_metadata(path).is_ok_and(|entry| entry.is_symlink());
        let mut folders = path.ancestors().skip(1);
        let moved = folders.find_map(|folder| match dunce::canonicalize(folder) {
            Ok(real) => Some(real != folder),
            Err(_) => link(folder).then_some(true),
        });
        fs::symlink_metadata(path).is_ok_and(|entry| entry.is_dir())
            || link(path)
            || moved == Some(true)
    }
}

#[cfg(unix)]
fn change_time(entry: &fs::Metadata) -> Option<SystemTime> {
    let seconds = entry.ctime().try_into().ok()?;
    let nanoseconds = entry.ctime_nsec().try_into().ok()?;
    SystemTime::UNIX_EPOCH.checked_add(Duration::new(seconds, nanoseconds))
}

#[cfg(not(unix))]
fn change_time(entry: &fs::Metadata) -> Option<SystemTime> {
    entry.modified().ok()
}

/// A change event for each unobserved input that changed during the preparation. A failed read
/// gives no event.
pub(super) fn changed(
    coverage: &Coverage<'_>,
    started: SystemTime,
    files: &dyn Observers,
) -> Vec<mokly_watch::error::Result<Event>> {
    changed_files(coverage, started, files)
        .chain(changed_names(coverage, files))
        .chain(changed_matches(coverage, files))
        .chain(serve_watch_ways::changed(&coverage.unobserved_ways, files))
        .map(Ok)
        .collect()
}

/// A file changed when it does not have the state that the preparation read, when its real path
/// is not the mapped one, or when it is a regular file modified after `started`, up to now. An
/// alias gives no event for a modification when its real file is observed or checked here too,
/// and reports the change.
fn changed_files<'c>(
    coverage: &'c Coverage<'_>,
    started: SystemTime,
    files: &'c dyn Observers,
) -> impl Iterator<Item = Event> + 'c {
    let now = files.now();
    let reported =
        |file: &Path| coverage.observed.contains(file) || coverage.unobserved.contains_key(file);
    coverage
        .unobserved
        .iter()
        .filter(move |(path, mapped)| {
            if coverage.reads.is_some_and(|reads| reads.changed(path)) {
                return true;
            }
            let modified = files
                .modified(path)
                .is_some_and(|time| earliest(started, time) <= time && time <= now);
            if !modified && mapped.is_none() {
                return false;
            }
            let Ok(identity) = files.identity(path) else {
                return modified;
            };
            mapped.is_some_and(|mapped| *mapped != identity)
                || modified && identity.is_none_or(|file| file == **path || !reported(&file))
        })
        .map(|(path, _)| Event::new(path.to_path_buf(), Kind::File))
}

/// A resolution directory changed when its names are not the recorded ones. A path that is or
/// was behind a link gives an event when its real path is not the mapped one, without a read of
/// the new directory. The real directory of an unchanged link has its own record.
fn changed_names<'c>(
    coverage: &'c Coverage<'_>,
    files: &'c dyn Observers,
) -> impl Iterator<Item = Event> + 'c {
    coverage
        .unobserved_directories
        .iter()
        .flat_map(|(path, directory)| {
            let Ok(identity) = files.identity(path) else {
                return Vec::new();
            };
            let linked =
                |target: &Option<PathBuf>| target.as_ref().is_some_and(|real| real != path);
            let moved = directory.mapped.is_some_and(|mapped| *mapped != identity);
            if linked(&identity) || moved && directory.mapped.is_some_and(linked) {
                let link = Event::new(path.to_path_buf(), Kind::Directory);
                return moved.then_some(link).into_iter().collect();
            }
            let Ok(names) = files.names(path) else {
                return Vec::new();
            };
            names
                .symmetric_difference(directory.names)
                .map(|name| Event::new(path.join(name), Kind::Membership))
                .collect()
        })
}

/// The folder of a template import changed when a name matches other than in the last bundle, or
/// when a link leads to another folder now. The record holds real folders only.
fn changed_matches<'c>(
    coverage: &'c Coverage<'_>,
    files: &'c dyn Observers,
) -> impl Iterator<Item = Event> + 'c {
    coverage
        .unobserved_templates
        .iter()
        .flat_map(|(path, lookups)| {
            let identity = files.identity(path);
            if identity.is_ok_and(|real| real.is_some_and(|real| real != **path)) {
                return vec![Event::new(path.to_path_buf(), Kind::Directory)];
            }
            let Ok(mut names) = files.entries(path) else {
                return Vec::new();
            };
            for lookup in *lookups {
                names.extend(lookup.files.iter().chain(&lookup.folders).cloned());
            }
            let differs = |name: &String| {
                let now = files.entry(&path.join(name));
                let mut lookups = lookups.iter();
                lookups.any(|lookup| lookup.differs(name, now.file, now.folder))
            };
            let names = names.into_iter().filter(differs);
            names
                .map(|name| Event::new(path.join(name), Kind::Membership))
                .collect()
        })
}

/// The earliest time of a change during a preparation that began at `started`. A time
/// with no sub-second part may come from a file system that keeps whole seconds.
pub(super) fn earliest(started: SystemTime, time: SystemTime) -> SystemTime {
    let whole = time
        .duration_since(SystemTime::UNIX_EPOCH)
        .is_ok_and(|elapsed| elapsed.subsec_nanos() == 0);
    let margin = if whole { WHOLE_SECOND_MARGIN } else { MARGIN };
    started
        .checked_sub(margin)
        .unwrap_or(SystemTime::UNIX_EPOCH)
}

#[cfg(test)]
#[path = "_tests_/serve_watch_files_tests.rs"]
mod serve_watch_files_tests;

#[cfg(test)]
#[path = "_tests_/serve_watch_template_replay_tests.rs"]
mod serve_watch_template_replay_tests;
