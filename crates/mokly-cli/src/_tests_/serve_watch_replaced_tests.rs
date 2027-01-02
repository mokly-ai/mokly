//! Another folder at the place of a reported one, from before its watch, starts one rebuild.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_css::dependencies::DirectoryDependency;
use mokly_watch::event::Event;
use mokly_watch::observer::ObserverMock;
use unimock::{MockFn, Unimock, matching};

use super::serve_watch_reports_tests::{at, failure};
use crate::serve_watch::WatchInputs;
use crate::serve_watch::serve_watch_tests::watch;
use crate::serve_watch_files::ObserversMock;

/// The events that each of two equal failures replays after changes from second 100 to second 110.
/// `changed` names each entry with an own change, and each folder whose names changed. `rules` leads
/// to `real` when `linked`, and the observer watches only the `watched` folders before the failure.
fn replacements(changed: [&[&str]; 2], linked: bool, watched: &'static [&str]) -> [Vec<String>; 2] {
    let events: Arc<Mutex<Vec<Event>>> = Arc::default();
    let sent = events.clone();
    let observer = Unimock::new((
        ObserverMock::observes
            .each_call(matching!(_))
            .answers_arc(Arc::new(|_, path| {
                watched.iter().any(|folder| path == Path::new(folder))
            })),
        ObserverMock::missing
            .each_call(matching!(_))
            .returns(BTreeSet::new()),
        ObserverMock::replace
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        ObserverMock::replay
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, replay| {
                let replay = replay.into_iter().map(Result::unwrap);
                sent.lock().unwrap().extend(replay);
            })),
    ))
    .no_verify_in_drop();
    let [own, names] = changed.map(|paths| {
        let paths: BTreeSet<_> = paths
            .iter()
            .map(|path| Path::new("/repo").join(path))
            .collect();
        move |path: &Path| at(if paths.contains(path) { 105 } else { 50 })
    });
    let files = Unimock::new((
        ObserversMock::now.each_call(matching!()).returns(at(110)),
        ObserversMock::identity
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| {
                Ok(Some(match path.strip_prefix("/repo/rules") {
                    Ok(below) if linked => {
                        Path::new("/repo/real").join(below).components().collect()
                    }
                    _ => path.into(),
                }))
            })),
        ObserversMock::link.each_call(matching!(_)).returns(None),
        ObserversMock::placed
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| Some(own(path)))),
        ObserversMock::renamed
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, path| Some(names(path.parent()?)))),
    ))
    .no_verify_in_drop();
    let mut failure = failure();
    let folder = failure.reported.first().unwrap().clone();
    failure.inputs.files.clear();
    if linked {
        failure.reported.insert(DirectoryDependency {
            path: "real/set".into(),
            ..folder
        });
    }
    let watch = watch(Arc::new(observer), files);
    let unused = Unimock::new(());
    [(); 2].map(|()| {
        watch.state.lock().unwrap().begin(at(100), &unused);
        watch.failed(Some(&failure), &[]);
        let events = std::mem::take(&mut *events.lock().unwrap());
        events
            .iter()
            .map(|event| {
                assert_eq!(event, &Event::inferred(event.path.clone()));
                let name = event.path.strip_prefix("/repo").unwrap();
                name.to_str().unwrap().replace('\\', "/")
            })
            .collect()
    })
}

#[test]
fn a_folder_that_took_the_place_of_a_reported_one_replays_once() {
    let repository: &[&str] = &["/repo"];
    let none: &[&str] = &[];
    for (name, own, names, linked, watched, expected) in [
        (
            "the folder",
            &["rules/set"][..],
            &["rules"][..],
            false,
            repository,
            &["rules/set"][..],
        ),
        (
            "the folder above",
            &["rules"],
            &[""],
            false,
            none,
            &["rules"],
        ),
        (
            "a watched place",
            &["rules"],
            &[""],
            false,
            repository,
            none,
        ),
        ("a new mode", &["rules/set"], none, false, repository, none),
        (
            "an entry beside it",
            none,
            &["rules"],
            false,
            repository,
            none,
        ),
        ("the link", &["rules"], &[""], true, none, &["rules"]),
        (
            "the folder of the link",
            &["real"],
            &[""],
            true,
            none,
            &["real"],
        ),
        (
            "a folder behind the link",
            &["real/set", "rules/set"],
            &["real", "rules"],
            true,
            repository,
            &["real/set"],
        ),
    ] {
        let [first, second] = replacements([own, names], linked, watched);
        assert_eq!(first, expected, "{name}");
        assert_eq!(second, none, "{name} again");
    }
}
