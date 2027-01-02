//! A save in a reported folder during the failed preparation starts the next rebuild.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use mokly_css::compile_lookups::CompileLookups;
use mokly_css::dependencies::{DirectoryDependency, PluginInput};
use mokly_watch::event::{Action, Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use unimock::{MockFn, Unimock, matching};

use crate::serve_watch::WatchInputs;
use crate::serve_watch::serve_watch_state_tests::lookups;
use crate::serve_watch::serve_watch_tests::watch;
use crate::serve_watch_files::ObserversMock;

pub(super) fn at(seconds: u64) -> SystemTime {
    SystemTime::UNIX_EPOCH + Duration::from_secs(seconds) + Duration::from_nanos(1)
}

pub(super) fn failure() -> CompileLookups {
    let folder = DirectoryDependency {
        path: "rules/set".into(),
        glob: "**/*.txt".into(),
        origin: PluginInput {
            plugin: "rules".into(),
            stylesheet: "app/view.css".into(),
            import: None,
        },
    };
    CompileLookups {
        reported: BTreeSet::from([folder]),
        ..lookups("rules/set", false)
    }
}

/// What the disk holds after a preparation from second 100 to second 110.
#[derive(Clone, Copy)]
struct Disk {
    /// The only name in the folder, with its time.
    file: (&'static str, u64),
    /// When an entry of the folder last changed.
    folder: u64,
    /// The folder is a link to another one.
    linked: bool,
    /// The observer watched the folder before the failure.
    watched: bool,
}

/// The events that the failure replays, and whether they start a rebuild.
async fn replayed(disk: Disk) -> (Vec<Event>, bool) {
    let events: Arc<Mutex<Vec<Event>>> = Arc::default();
    let (sent, taken) = (events.clone(), events.clone());
    let missing = ["/repo/rules", "/repo/rules/set"].map(Into::into);
    let missing = if disk.watched {
        BTreeSet::new()
    } else {
        BTreeSet::from(missing)
    };
    let observer = Unimock::new((
        ObserverMock::observes.each_call(matching!(_)).returns(true),
        ObserverMock::missing
            .each_call(matching!(_))
            .returns(missing),
        ObserverMock::replace
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        ObserverMock::rescan
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        ObserverMock::recover
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        ObserverMock::replay
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, replay| {
                let replay = replay.into_iter().map(Result::unwrap);
                sent.lock().unwrap().extend(replay);
            })),
        ObserverMock::take
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                taken.lock().unwrap().iter().cloned().map(Ok).collect()
            })),
    ))
    .no_verify_in_drop();
    let files = Unimock::new((
        ObserversMock::now.each_call(matching!()).returns(at(110)),
        ObserversMock::identity
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                let linked = disk.linked && path == Path::new("/repo/rules/set");
                Ok(Some(if linked {
                    "/repo/real".into()
                } else {
                    path.into()
                }))
            })),
        ObserversMock::link.each_call(matching!(_)).returns(None),
        ObserversMock::names
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                Ok(BTreeSet::from([disk.file.0.to_owned()]))
            })),
        ObserversMock::saved
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                path.ends_with(disk.file.0).then(|| at(disk.file.1))
            })),
        ObserversMock::modified
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                path.ends_with(disk.file.0).then(|| at(disk.file.1))
            })),
        ObserversMock::renamed
            .each_call(matching!(_))
            .returns(at(disk.folder)),
        ObserversMock::placed
            .each_call(matching!(_))
            .returns(at(disk.folder)),
        ObserversMock::touched
            .each_call(matching!(_))
            .returns(at(disk.file.1.max(disk.folder))),
        ObserversMock::leads_on
            .each_call(matching!(_))
            .returns(false),
    ))
    .no_verify_in_drop();
    let watch = watch(Arc::new(observer), files);
    let unused = Unimock::new(());
    watch.state.lock().unwrap().begin(at(100), &unused);
    watch.failed(Some(&failure()), &[]);
    let mut batch = Batch::default();
    watch.drain(&mut batch, Arc::new(Unimock::new(()))).await;
    let events = events.lock().unwrap().clone();
    (events, batch.action == Some(Action::Rebuild))
}

#[tokio::test]
async fn a_change_of_a_folder_without_a_watch_replays_once_it_has_one() {
    let still = Disk {
        file: ("two.txt", 50),
        folder: 50,
        linked: false,
        watched: false,
    };
    let saved = Disk {
        file: ("two.txt", 105),
        folder: 105,
        ..still
    };
    let file = (Path::new("/repo/rules/set/two.txt"), Kind::File);
    let folder = (Path::new("/repo/rules/set"), Kind::Directory);
    for (name, disk, expected) in [
        ("no change", still, None),
        ("a new file", saved, Some(file)),
        (
            "an edit",
            Disk {
                folder: 50,
                ..saved
            },
            Some(file),
        ),
        (
            "a file that moved in or out",
            Disk {
                file: still.file,
                ..saved
            },
            Some(folder),
        ),
        (
            "an edit that the pattern leaves out",
            Disk {
                file: ("two.md", 105),
                ..still
            },
            None,
        ),
        (
            "a time ahead of the clock",
            Disk {
                file: ("two.txt", 500),
                ..still
            },
            None,
        ),
        (
            "a link",
            Disk {
                linked: true,
                ..saved
            },
            None,
        ),
        (
            "a folder with a watch",
            Disk {
                watched: true,
                ..saved
            },
            None,
        ),
    ] {
        let (events, rebuilds) = replayed(disk).await;
        let events: Vec<_> = events
            .iter()
            .map(|event| (event.path.as_path(), event.kind))
            .collect();
        assert_eq!(events, Vec::from_iter(expected), "{name}");
        assert_eq!(rebuilds, expected.is_some(), "{name}");
    }
}
