//! The lookups of a failed import join the active watch, and the next adopted candidate ends them.

use std::collections::BTreeSet;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::SystemTime;

use mokly_css::compile_lookups::CompileLookups;
use mokly_css::watch_inputs;
use mokly_source_interface::read_states::{
    FileState, FileStatesMock, FollowedLinksMock, ReadStates,
};
use mokly_watch::event::{Action, Batch, Event, Kind};
use mokly_watch::observer::ObserverMock;
use mokly_watch::plan::Plan;
use unimock::{Clause, MockFn, Unimock, matching};

use super::serve_watch_coverage_tests::adoptable;
use super::serve_watch_stale_tests::replayed;
use super::serve_watch_tests::{config, prepared, watch};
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
        reported: BTreeSet::new(),
        reads: Arc::new(reads),
    }
}

/// A disk without a link, where each folder exists.
pub(crate) fn unlinked() -> impl Clause {
    (
        ObserversMock::identity
            .each_call(matching!(_))
            .answers(&|_, path| Ok(Some(path.into()))),
        ObserversMock::link.each_call(matching!(_)).returns(None),
    )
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
        unlinked(),
        ObserversMock::leads_on
            .each_call(matching!(_))
            .returns(true),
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
    let folder = Event::new("/repo/app/new".into(), Kind::Directory);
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
        let event = Event::new(Path::new("/repo").join(file), Kind::File);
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

/// The observer already reports the files beside a root, to see a move of the root.
#[tokio::test]
async fn a_file_beside_a_root_rebuilds_also_when_a_lookup_adds_its_folder() {
    let event = Event::new("/repo/tools/ready.flag".into(), Kind::File);
    let watched = watched(vec![event]);
    let plan = Plan::new(&config("tools/nested"), &[], &[], &BTreeSet::new()).unwrap();
    watched.watch.state.lock().unwrap().plan = plan;
    let lookups = lookups("tools/generated.cache", false);
    watched.watch.failed(Some(&lookups), &[]);
    let mut batch = Batch::default();
    let reporter = Arc::new(Unimock::new(()));
    watched.watch.drain(&mut batch, reporter).await;
    assert_eq!(batch.action, Some(Action::Rebuild));
}

#[tokio::test]
async fn a_folder_in_the_place_of_a_file_that_blocked_a_failed_build_rebuilds() {
    for (kind, action) in [(Kind::Directory, Some(Action::Rebuild)), (Kind::File, None)] {
        let blocker = Path::new("/repo/cache/notes");
        let watched = watched(vec![Event::new(blocker.into(), kind)]);
        let lookups = lookups("cache/deep/gone.css", false);
        let links = Unimock::new((
            FollowedLinksMock::moved
                .each_call(matching!(_))
                .returns(false),
            FollowedLinksMock::blocked
                .each_call(matching!())
                .returns(BTreeSet::from([blocker.to_owned()])),
        ));
        lookups.reads.follow(Arc::new(links.no_verify_in_drop()));
        watched.watch.failed(Some(&lookups), &[]);
        let mut batch = Batch::default();
        let reporter = Arc::new(Unimock::new(()));
        watched.watch.drain(&mut batch, reporter).await;
        assert_eq!(batch.action, action, "{kind:?}");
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
        let event = Event::new("/repo/specs/helper.ts".into(), Kind::File);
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
