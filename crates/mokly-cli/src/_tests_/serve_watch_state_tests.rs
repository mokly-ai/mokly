//! The lookups of a failed import join the active watch, and the next adopted candidate ends them.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_watch::event::{Action, Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use mokly_watch::plan::Plan;
use unimock::{MockFn, Unimock, matching};

use super::serve_watch_coverage_tests::adoptable;
use super::serve_watch_stale_tests::replayed;
use super::serve_watch_tests::{prepared, watch};
use super::{WatchInputs, WatchedInputs};
use crate::serve_watch_files::ObserversMock;

/// The lookups of an import whose one target `file` was absent. `created` says whether the file
/// exists now.
pub(crate) fn lookups(file: &str, created: bool) -> CompileLookups {
    let reads = ReadStates::new(Arc::new(
        Unimock::new(
            FileStatesMock::state
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    Ok(created.then(|| FileState::new("1:1", 4, 100)))
                })),
        )
        .no_verify_in_drop(),
    ));
    reads.absent(&Path::new("/repo").join(file));
    CompileLookups {
        inputs: watch_inputs::WatchInputs {
            files: BTreeSet::from([file.into()]),
            ..Default::default()
        },
        reads: Arc::new(reads),
    }
}

struct Watched {
    watch: Arc<WatchedInputs>,
    /// The plans that the observer attached.
    attached: Arc<Mutex<Vec<Plan>>>,
    /// The events that the watch replayed to the observer.
    events: Arc<Mutex<Vec<Event>>>,
}

/// A watch whose observer reports the direct children of `/repo/app` only. It takes `taken`
/// once.
fn watched(taken: Vec<Event>) -> Watched {
    let attached = Arc::new(Mutex::new(Vec::new()));
    let events = Arc::new(Mutex::new(Vec::new()));
    let attach = |attached: Arc<Mutex<Vec<Plan>>>| {
        Arc::new(move |_: &Unimock, plan: &Plan| {
            attached.lock().unwrap().push(plan.clone());
            Ok(())
        })
    };
    let observer = Unimock::new((
        ObserverMock::observes
            .each_call(matching!(_))
            .answers(&|_, directory| directory == Path::new("/repo/app")),
        ObserverMock::replace
            .each_call(matching!(_))
            .answers_arc(attach(attached.clone())),
        ObserverMock::rescan
            .each_call(matching!(_))
            .answers_arc(attach(attached.clone())),
        ObserverMock::take
            .each_call(matching!())
            .answers_arc(Arc::new({
                let taken = Mutex::new(taken);
                move |_| {
                    let events = std::mem::take(&mut *taken.lock().unwrap());
                    events.into_iter().map(Ok).collect()
                }
            })),
        replayed(events.clone()),
    ))
    .no_verify_in_drop();
    let files = Unimock::new((
        ObserversMock::now
            .each_call(matching!())
            .returns(SystemTime::UNIX_EPOCH),
        ObserversMock::modified
            .each_call(matching!(_))
            .returns(None),
        ObserversMock::touched.each_call(matching!(_)).returns(None),
    ))
    .no_verify_in_drop();
    Watched {
        watch: watch(Arc::new(observer), files),
        attached,
        events,
    }
}

fn holds(plan: &Plan, file: &str) -> bool {
    plan.exact.contains_key(&Path::new("/repo").join(file))
}

#[tokio::test]
async fn a_new_folder_of_a_failed_import_rebuilds_until_a_candidate_is_adopted() {
    let folder = Event {
        path: "/repo/app/new".into(),
        kind: Kind::Directory,
    };
    let watched = watched(vec![folder]);
    let reporter = || Arc::new(Unimock::new(()));
    watched
        .watch
        .failed(Some(&lookups("app/new/gone.css", false)), &[]);
    let mut batch = Batch::default();
    assert!(watched.watch.drain(&mut batch, reporter()).await);
    assert_eq!(batch.action, Some(Action::Rebuild));

    let next = prepared("specs", Unimock::new(adoptable()));
    let candidate = watched.watch.candidate(&next).unwrap();
    watched.watch.clone().adopt(candidate, &next);
    watched.watch.drain(&mut Batch::default(), reporter()).await;
    let attached: Vec<_> = watched
        .attached
        .lock()
        .unwrap()
        .iter()
        .map(|plan| holds(plan, "app/new/gone.css"))
        .collect();
    assert_eq!(attached, [true, true, true, false]);
}

#[tokio::test]
async fn only_the_lookups_of_a_failure_rebuild_in_a_folder_that_they_add() {
    for (file, rebuilds) in [
        ("cache/gone.css", true),
        ("cache/written.txt", false),
        ("specs/helper.ts", true),
    ] {
        let event = Event {
            path: Path::new("/repo").join(file),
            kind: Kind::File,
        };
        let watched = watched(vec![event]);
        watched
            .watch
            .failed(Some(&lookups("cache/gone.css", false)), &[]);
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        watched.watch.drain(&mut batch, reporter).await;
        assert_eq!(batch.action.is_some(), rebuilds, "{file}");
    }
}

#[test]
fn a_later_failed_import_replaces_the_lookups_and_another_failure_keeps_them() {
    let watched = watched(Vec::new());
    watched
        .watch
        .failed(Some(&lookups("first/a.css", false)), &[]);
    watched
        .watch
        .failed(Some(&lookups("second/b.css", false)), &[]);
    watched.watch.failed(None, &[]);
    let plan = watched.watch.state.lock().unwrap().active_plan();
    assert!(!holds(&plan, "first/a.css"));
    assert!(holds(&plan, "second/b.css"));
}

#[test]
fn a_target_that_appeared_before_its_folder_had_a_watch_replays() {
    let replays = |file: &str, created| {
        let watched = watched(Vec::new());
        watched.watch.failed(Some(&lookups(file, created)), &[]);
        let events = watched.events.lock().unwrap();
        events.len()
    };
    assert_eq!(replays("app/new/gone.css", true), 1);
    assert_eq!(replays("app/new/gone.css", false), 0);
    assert_eq!(replays("app/gone.css", true), 0, "the watcher reports it");
}

#[tokio::test]
async fn the_expected_output_of_a_failure_starts_no_rebuild() {
    for expected in [false, true] {
        let event = Event {
            path: "/repo/specs/helper.ts".into(),
            kind: Kind::File,
        };
        let watched = watched(vec![event]);
        let lookups = lookups("specs/gone.css", true);
        if expected {
            let written = Path::new("/repo/specs/helper.ts");
            lookups.reads.expect(written, || true);
        }
        watched.watch.failed(Some(&lookups), &[]);
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        watched.watch.drain(&mut batch, reporter).await;
        assert_eq!(batch.action.is_none(), expected);
    }
}
