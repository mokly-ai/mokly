//! Module resolution inputs outside the active watcher replay when a name or a real path changed
//! during a preparation, whatever the modification times say.

use std::collections::{BTreeMap, BTreeSet};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::render_sources::JavaScriptGeneration;
use mokly_source_interface::error::SourceError;
use mokly_source_interface::tree::{Child, FileKind, SourceTreeMock};
use mokly_watch::event::{Event, Kind};
use mokly_watch::observer::ObserverMock;
use unimock::{MockFn, Unimock, matching};

use super::WatchInputs;
use super::serve_watch_stale_tests::{at, clock, generation_of, replayed};
use super::serve_watch_tests::{catalogue, prepared, watch};
use crate::serve_watch_files::{NativeObservers, Observers, ObserversMock};

/// The bundle consumed the package at `lib` and looked in `absent`. `alias` is a link to `lib`,
/// and `lookup` is a link to the empty directory `empty`.
fn consumed() -> PreparedCatalogue {
    let names = |names: &[&str]| names.iter().map(|name| (*name).into()).collect();
    let mut catalogue = catalogue();
    catalogue.model.sources.clear();
    catalogue.javascript.generation = Some(JavaScriptGeneration {
        resolution_files: names(&["lib/value.js", "alias/value.js", "lib/package.json"]),
        resolution_directories: BTreeMap::from([
            ("lib".into(), names(&["value.js"])),
            ("alias".into(), names(&["value.js"])),
            ("absent".into(), BTreeSet::new()),
            ("lookup".into(), BTreeSet::new()),
        ]),
        resolution_targets: BTreeMap::from([
            ("lib/value.js".into(), Some("/repo/lib/value.js".into())),
            ("alias/value.js".into(), Some("/repo/lib/value.js".into())),
            ("lib/package.json".into(), None),
            ("lib".into(), Some("/repo/lib".into())),
            ("alias".into(), Some("/repo/lib".into())),
            ("absent".into(), None),
            ("lookup".into(), Some("/repo/empty".into())),
        ]),
        ..Default::default()
    });
    catalogue
}

/// The state of the repository after the watcher is attached. No file has a new time.
#[derive(Clone)]
struct Disk {
    /// The real path of each file and directory that exists.
    real: BTreeMap<&'static Path, &'static Path>,
    /// The names in each real directory. A read of any other directory fails the test.
    names: BTreeMap<&'static Path, Vec<&'static str>>,
}

fn unchanged() -> Disk {
    Disk {
        real: BTreeMap::from(
            [
                ("lib", "lib"),
                ("lib/value.js", "lib/value.js"),
                ("alias", "lib"),
                ("alias/value.js", "lib/value.js"),
                ("lookup", "empty"),
            ]
            .map(|(path, real)| (Path::new(path), Path::new(real))),
        ),
        names: BTreeMap::from([
            (Path::new("lib"), vec!["value.js"]),
            (Path::new("absent"), vec![]),
        ]),
    }
}

/// `Path` equality holds for both separators of Windows.
fn relative(path: &Path) -> &Path {
    path.strip_prefix("/repo").unwrap()
}

/// The events that a candidate replays when only `observed` directories had a watch.
fn events(disk: Disk, observed: &'static [&'static str]) -> Vec<(PathBuf, Kind)> {
    let events = Arc::new(Mutex::new(Vec::new()));
    let observer = Arc::new(
        Unimock::new((
            ObserverMock::observes
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, directory: &Path| {
                    let directory = relative(directory);
                    observed.iter().any(|path| directory == Path::new(path))
                })),
            ObserverMock::replace
                .next_call(matching!(_))
                .returns(Ok(())),
            replayed(events.clone()),
        ))
        .no_verify_in_drop(),
    );
    let listed = disk.clone();
    let factory = Unimock::new((
        clock(at(100), at(110)),
        ObserversMock::modified
            .each_call(matching!(_))
            .returns(Some(at(1))),
        ObserversMock::identity
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path: &Path| {
                Ok(disk
                    .real
                    .get(relative(path))
                    .map(|real| Path::new("/repo").join(real)))
            })),
        ObserversMock::link.each_call(matching!(_)).returns(None),
        ObserversMock::names
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path: &Path| {
                let names = &listed.names[relative(path)];
                Ok(names.iter().map(|name| (*name).into()).collect())
            })),
    ))
    .no_verify_in_drop();
    let watch = watch(observer, factory);
    watch.begin();
    watch
        .candidate(&prepared("specs", generation_of(consumed())))
        .unwrap();
    let events: Vec<Event> = std::mem::take(&mut *events.lock().unwrap());
    events
        .into_iter()
        .map(|event| (relative(&event.path).into(), event.kind))
        .collect()
}

#[test]
fn an_unchanged_module_folder_and_an_absent_lookup_folder_replay_nothing() {
    assert_eq!(events(unchanged(), &[""]), []);
}

#[test]
fn a_changed_name_replays_once_for_a_real_directory_and_its_alias() {
    let mut added = unchanged();
    added
        .names
        .insert(Path::new("lib"), vec!["value.js", "value.ts"]);
    let value = || ("lib/value.ts".into(), Kind::Membership);
    assert_eq!(events(added.clone(), &[""]), [value()]);
    assert_eq!(events(added, &["", "lib"]), [], "the watcher reports it");

    let mut removed = unchanged();
    removed.names.insert(Path::new("lib"), vec![]);
    assert_eq!(
        events(removed, &[""]),
        [("lib/value.js".into(), Kind::Membership)]
    );

    let mut installed = unchanged();
    let absent = Path::new("absent");
    installed.real.insert(absent, absent);
    installed.names.insert(absent, vec!["index.js"]);
    assert_eq!(
        events(installed, &[""]),
        [("absent/index.js".into(), Kind::Membership)]
    );
}

#[test]
fn a_real_path_that_is_not_the_mapped_one_replays_without_a_new_time() {
    for (path, real) in [
        ("lib/value.js", Some("store/value.js")),
        ("alias/value.js", Some("store/value.js")),
        ("alias/value.js", None),
        ("lib/package.json", Some("lib/package.json")),
    ] {
        let mut disk = unchanged();
        match real {
            Some(real) => disk.real.insert(Path::new(path), Path::new(real)),
            None => disk.real.remove(Path::new(path)),
        };
        assert_eq!(
            events(disk, &[""]),
            [(path.into(), Kind::File)],
            "{path} {real:?}"
        );
    }
}

/// The new directory can lie outside every admitted folder, so Serve does not list it.
#[test]
fn a_directory_link_with_another_real_path_replays_without_a_read_of_the_new_directory() {
    for (path, real) in [
        ("alias", Some("other")),
        ("absent", Some("other")),
        ("lib", Some("store")),
        ("lookup", Some("lookup")),
        ("lookup", None),
    ] {
        let mut disk = unchanged();
        match real {
            Some(real) => disk.real.insert(Path::new(path), Path::new(real)),
            None => disk.real.remove(Path::new(path)),
        };
        assert_eq!(
            events(disk, &["", "other"]),
            [(path.into(), Kind::Directory)],
            "{path} {real:?}"
        );
    }
}

#[test]
fn names_leave_out_folders_and_read_an_absent_directory_as_empty() {
    let failed = |kind: io::ErrorKind| {
        move |_: &Unimock, path: &Path| {
            Err(SourceError::Io {
                operation: "list directory",
                path: path.into(),
                source: io::Error::from(kind),
            })
        }
    };
    let tree = Unimock::new((
        SourceTreeMock::children
            .some_call(matching!((path) if *path == Path::new("/repo/lib")))
            .answers(&|_, _| {
                Ok([
                    ("nested", FileKind::Directory),
                    ("linked", FileKind::Symlink),
                    ("value.js", FileKind::File),
                ]
                .map(|(name, kind)| Child {
                    name: name.into(),
                    kind,
                })
                .into())
            }),
        SourceTreeMock::children
            .some_call(matching!((path) if *path == Path::new("/repo/absent")))
            .answers_arc(Arc::new(failed(io::ErrorKind::NotFound))),
        SourceTreeMock::children
            .some_call(matching!((path) if *path == Path::new("/repo/locked")))
            .answers_arc(Arc::new(failed(io::ErrorKind::PermissionDenied))),
    ));
    let observers = NativeObservers(Arc::new(tree));
    let names = |path: &str| observers.names(&PathBuf::from("/repo").join(path));
    assert_eq!(
        names("lib").unwrap(),
        BTreeSet::from(["linked".into(), "value.js".into()])
    );
    assert_eq!(names("absent").unwrap(), BTreeSet::new());
    assert!(matches!(
        names("locked"),
        Err(SourceError::Io { source, .. }) if source.kind() == io::ErrorKind::PermissionDenied
    ));
}
