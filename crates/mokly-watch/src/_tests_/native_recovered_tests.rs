//! An event says whether it exists only because the observer recovers a hidden move.

use std::collections::{BTreeMap, BTreeSet};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{Child, FileKind, Node, SourceTree, SourceTreeMock};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{DirectoryWatch, DirectoryWatchMock, WatchFactoryMock};
use crate::event::{Event, Kind, Source};
use crate::observer::Observer;
use crate::plan::Plan;

use super::NativeObserver;
use super::native_registration_tests::{config, path, paths};

/// The folders on the disk.
#[derive(Default)]
struct Disk {
    folders: BTreeSet<PathBuf>,
    /// Each folder that left its place to another one.
    moves: Vec<PathBuf>,
    /// A folder that lists with an error.
    locked: Option<PathBuf>,
    /// The next folder that gets a watch becomes the locked one.
    locks: bool,
}

struct Watched {
    disk: Arc<Mutex<Disk>>,
    observer: NativeObserver,
    plan: Plan,
}

fn tree(disk: &Arc<Mutex<Disk>>) -> Arc<dyn SourceTree> {
    let [nodes, names] = [(); 2].map(|()| disk.clone());
    Arc::new(Unimock::new((
        SourceTreeMock::project
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path: &Path| {
                let folder = nodes.lock().unwrap().folders.contains(path);
                let kind = [FileKind::File, FileKind::Directory][usize::from(folder)];
                Ok(Some(Node {
                    identity: path.into(),
                    kind,
                    lexical_kind: kind,
                }))
            })),
        SourceTreeMock::children
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, directory: &Path| {
                let disk = names.lock().unwrap();
                if disk.locked.as_deref() == Some(directory) {
                    return Err(SourceError::Io {
                        operation: "children",
                        path: directory.into(),
                        source: io::Error::from(io::ErrorKind::PermissionDenied),
                    });
                }
                let children = disk.folders.iter();
                let children = children.filter(|folder| folder.parent() == Some(directory));
                Ok(children
                    .map(|folder| Child {
                        name: folder.file_name().unwrap().to_str().unwrap().into(),
                        kind: FileKind::Directory,
                    })
                    .collect())
            })),
    )))
}

/// A handle whose watch of a path stays with the folder that was there.
fn watch(disk: &Arc<Mutex<Disk>>) -> Box<dyn DirectoryWatch> {
    let places = |disk: &Mutex<Disk>, path: &Path| {
        let moves = &disk.lock().unwrap().moves;
        moves.iter().filter(|top| path.starts_with(top)).count()
    };
    let [added, current] = [(); 2].map(|()| disk.clone());
    let attached = Arc::new(Mutex::new(BTreeMap::new()));
    let watched = attached.clone();
    Box::new(
        Unimock::new((
            DirectoryWatchMock::update
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, add, _| {
                    let places = add.iter().map(|path| (path.clone(), places(&added, path)));
                    attached.lock().unwrap().extend(places);
                    let mut disk = added.lock().unwrap();
                    if std::mem::take(&mut disk.locks) {
                        disk.locked = add.last().cloned();
                    }
                    Ok(add.clone())
                })),
            DirectoryWatchMock::current
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, path| {
                    watched.lock().unwrap().get(path) == Some(&places(&current, path))
                })),
        ))
        .no_verify_in_drop(),
    )
}

impl Watched {
    fn new() -> Self {
        let disk = Arc::new(Mutex::new(Disk {
            folders: paths(&["/repo", "/repo/specs", "/repo/specs/a", "/repo/specs/a/b"]),
            ..Disk::default()
        }));
        let watches = disk.clone();
        let factory = WatchFactoryMock::create
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| Ok(watch(&watches))));
        let factory = Arc::new(Unimock::new(factory));
        let plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
        let observer = NativeObserver::with_factory(tree(&disk), &plan, factory).unwrap();
        Self {
            disk,
            observer,
            plan,
        }
    }

    /// Another folder takes the place of `folder`, and the last event of it has `kind`.
    fn replace(&self, folder: &str, kind: Kind) {
        let folder = path(folder);
        self.disk.lock().unwrap().moves.push(folder.clone());
        self.event(&folder, kind);
    }

    /// The new folder `folder`, and its events.
    fn create(&self, folder: &str, kind: Kind) {
        let folder = path(folder);
        self.disk.lock().unwrap().folders.insert(folder.clone());
        self.event(&folder, kind);
    }

    fn event(&self, folder: &Path, kind: Kind) {
        for kind in [Kind::Rename, kind] {
            self.observer
                .inbox
                .send(Ok(Event::new(folder.into(), kind)));
        }
        self.observer.take();
    }

    /// What gives a save in `folder`.
    fn source(&self, folder: &str) -> Source {
        let file = path(folder).join("file.txt");
        self.observer.inbox.send(Ok(Event::new(file, Kind::File)));
        self.observer.take().remove(0).unwrap().source
    }
}

#[test]
fn only_a_hidden_move_that_leaves_a_watch_behind_needs_a_recovery() {
    let watched = Watched::new();
    let sources = || ["/repo/specs", "/repo/specs/a", "/repo/specs/a/b"].map(|f| watched.source(f));
    let named = [Source::Named; 3];
    let below = [Source::Named, Source::Recovered, Source::Recovered];
    let recover = || watched.observer.recover(&watched.plan).unwrap();
    let rescan = || watched.observer.rescan(&watched.plan).unwrap();
    // The folder kept its watch, as below a link that got the same target again.
    watched.event(&path("/repo/specs/a"), Kind::Metadata);
    recover();
    assert_eq!(sources(), named);
    watched.replace("/repo/specs/a", Kind::Metadata);
    recover();
    assert_eq!(sources(), below);
    // A scan gives no new watch to a folder that has one.
    rescan();
    assert_eq!(sources(), below);
    // Only the recovery tells of this move too.
    watched.replace("/repo/specs/a/b", Kind::Rename);
    rescan();
    assert_eq!(sources(), below);
    watched.replace("/repo/specs/a", Kind::Directory);
    rescan();
    assert_eq!(sources(), named);
}

#[test]
fn a_named_scan_that_ends_well_gives_a_found_folder_its_watch() {
    let watched = Watched::new();
    let new = "/repo/specs/new";
    let recover = || watched.observer.recover(&watched.plan).unwrap();
    watched.create(new, Kind::Metadata);
    recover();
    assert_eq!(watched.source(new), Source::Recovered);
    assert!(!watched.observer.observes(&path(new)));
    assert!(!watched.observer.covers(&watched.plan));
    // The platform never had a watch there, so another hidden move changes nothing.
    watched.replace(new, Kind::Metadata);
    recover();
    watched.disk.lock().unwrap().locked = Some(path("/repo/specs/a"));
    assert!(watched.observer.rescan(&watched.plan).is_err());
    assert_eq!(watched.source(new), Source::Recovered);
    watched.disk.lock().unwrap().locked = None;
    watched.observer.replace(&watched.plan).unwrap();
    assert_eq!(watched.source(new), Source::Recovered);
    watched.observer.rescan(&watched.plan).unwrap();
    assert_eq!(watched.source(new), Source::Named);
    assert!(watched.observer.observes(&path(new)));
    assert!(watched.observer.covers(&watched.plan));
}

/// The scan fails after the new folder has its watch.
#[test]
fn a_recovery_that_fails_late_still_marks_the_folder_that_it_found() {
    let watched = Watched::new();
    watched.create("/repo/specs/new", Kind::Metadata);
    watched.disk.lock().unwrap().locks = true;
    assert!(watched.observer.recover(&watched.plan).is_err());
    assert_eq!(watched.source("/repo/specs/new"), Source::Recovered);
}

/// A named scan ends the watch of a folder that left, and finds the folder when it is back.
#[test]
fn a_replaced_folder_that_left_gets_a_named_watch_when_it_is_back() {
    let watched = Watched::new();
    let folder = "/repo/specs/a/b";
    watched.replace(folder, Kind::Metadata);
    watched.observer.recover(&watched.plan).unwrap();
    assert_eq!(watched.source(folder), Source::Recovered);
    watched.disk.lock().unwrap().folders.remove(&path(folder));
    watched.observer.rescan(&watched.plan).unwrap();
    watched.disk.lock().unwrap().folders.insert(path(folder));
    watched.observer.rescan(&watched.plan).unwrap();
    assert_eq!(watched.source(folder), Source::Named);
}

/// A plan can need a new folder by itself. That needs no scan.
#[test]
fn a_new_target_gives_its_folder_a_watch_without_a_recovery() {
    let mut watched = Watched::new();
    let input = |file: &str| {
        let files = BTreeSet::from([file.into()]);
        Plan::new(&config(), &[], &[], &files).unwrap()
    };
    watched.create("/repo/assets", Kind::Metadata);
    watched.plan = input("assets/logo.svg");
    watched.observer.recover(&watched.plan).unwrap();
    assert_eq!(watched.source("/repo/assets"), Source::Named);
    // The scan of the root `specs` can find this folder, so the file is no target.
    watched.create("/repo/specs/new", Kind::Metadata);
    watched.observer.recover(&watched.plan).unwrap();
    watched.plan = input("specs/new/logo.svg");
    watched.observer.replace(&watched.plan).unwrap();
    assert_eq!(watched.source("/repo/specs/new"), Source::Recovered);
}

/// A rule link can get another target in each rebuild. The observer then makes a new handle.
#[test]
fn a_new_handle_for_a_rule_link_keeps_what_needs_a_recovery() {
    for (kind, expected) in [
        (Kind::Metadata, Source::Recovered),
        (Kind::Directory, Source::Named),
    ] {
        let watched = Watched::new();
        watched.create("/repo/specs/new", Kind::Metadata);
        watched.replace("/repo/specs/a", kind);
        let mut plan = Plan::new(&config(), &[], &[], &BTreeSet::new()).unwrap();
        plan.link_rules(&BTreeMap::from([(path("/repo/specs"), path("/repo/real"))]));
        assert!(plan.roots.contains(&path("/repo/real")));
        watched.observer.replace(&plan).unwrap();
        assert_eq!(watched.source("/repo/specs"), Source::Named);
        assert_eq!(watched.source("/repo/specs/new"), Source::Recovered);
        assert_eq!(watched.source("/repo/specs/a"), expected, "{kind:?}");
    }
}

/// The caller hands the events of the last observer to the next one.
#[test]
fn a_replayed_event_keeps_what_gave_it() {
    let watched = Watched::new();
    let file = path("/repo/specs/a/file.txt");
    let event = |source| {
        let mut event = Event::new(file.clone(), Kind::File);
        event.source = source;
        Ok(event)
    };
    let source = |events| {
        watched.observer.replay(events);
        watched.observer.take().remove(0).unwrap().source
    };
    let [named, recovered] = [Source::Named, Source::Recovered];
    let kept = [recovered, Source::Inferred];
    assert_eq!(kept.map(|given| source(vec![event(given)])), kept);
    assert_eq!(source(vec![event(recovered), event(named)]), named);
    // The new observer sees the same file by itself too.
    watched.observer.replay(vec![event(recovered)]);
    assert_eq!(watched.source("/repo/specs/a"), named);
    watched.replace("/repo/specs/a", Kind::Metadata);
    watched.observer.recover(&watched.plan).unwrap();
    assert_eq!(watched.source("/repo/specs/a"), recovered);
    assert_eq!(source(vec![event(named)]), named);
}
