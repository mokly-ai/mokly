//! Workspace projections run as scheduled tasks and keep the sequential result and error.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::projection_workspace::{BeforeUsage, WorkspaceProjection};
use mokly_model::public_detail::{EntryDetailV4, InputChange};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use super::comparison_details_bases::{Closes, Hold, Reads, holding, reading};
use super::comparison_details_support::{PATHS, SCREENS, Schedule, details, result, route, usage};
use crate::comparison_details::project;
use crate::comparison_usage::UsageStore;
use crate::error::{Error, Result};
use crate::stage_support::{active, writer, writer_with_spill_limit};
use crate::transaction::{Cancellation, CancellationMock};

fn project_retained(
    details: &mut BTreeMap<String, EntryDetailV4>,
    result: &ComparisonResult,
    usage: &dyn BeforeUsage,
    cancellation: &dyn Cancellation,
) -> Result<()> {
    project(
        details,
        result,
        WorkspaceProjection::with_before_usage(result, usage),
        cancellation,
    )
}

/// The literal input change of one fixture screen.
fn change(path: &str) -> Vec<InputChange> {
    serde_json::from_value(json!([{
        "instanceId": "i", "title": "Button", "viewport": "desktop", "colorScheme": "light",
        "before": {"label": ["string", format!("{path} before")]},
        "after": {"label": ["string", format!("{path} after")]}
    }]))
    .unwrap()
}

/// Run the scheduled tasks in `order`, and record each scheduled count.
fn ordered(order: Vec<usize>, counts: Arc<Mutex<Vec<usize>>>) -> Schedule {
    Arc::new(move |count, task| {
        counts.lock().unwrap().push(count);
        for index in &order {
            task.run(*index);
        }
    })
}

/// Every order of the detail indices, so that a test can finish tasks in each.
fn orders(items: &[usize]) -> Vec<Vec<usize>> {
    if items.len() <= 1 {
        return vec![items.to_vec()];
    }
    let mut all = Vec::new();
    for (position, first) in items.iter().enumerate() {
        let mut rest = items.to_vec();
        rest.remove(position);
        for mut order in orders(&rest) {
            order.insert(0, *first);
            all.push(order);
        }
    }
    all
}

#[test]
fn projects_each_detail_as_a_scheduled_task_and_keeps_its_own_result() {
    let cancellation = active();
    let counts = Arc::new(Mutex::new(Vec::new()));
    let reads = Reads::default();
    let result = result(ordered(vec![3, 2, 1, 0], counts.clone()));
    let mut details = details();
    project_retained(
        &mut details,
        &result,
        &reading(reads.clone(), &[]),
        &cancellation,
    )
    .unwrap();
    assert_eq!(*counts.lock().unwrap(), [PATHS.len()]);
    assert_eq!(reads.routes(), [route("c"), route("b"), route("a")]);
    for path in SCREENS {
        let workspace = details[path].workspace.as_ref().unwrap();
        assert_eq!(workspace.input_changes, change(path), "{path}");
    }
    let button = details["button"].workspace.as_ref().unwrap();
    assert!(button.input_changes.is_empty());
}

#[test]
fn returns_the_earliest_failed_path_whatever_order_the_projections_finish_in() {
    let failing: &'static [&'static str] = &["b/index.desktop.html", "c/index.desktop.html"];
    for order in orders(&[0, 1, 2, 3]) {
        let cancellation = active();
        let reads = Reads::default();
        let counts = Arc::new(Mutex::new(Vec::new()));
        let result = result(ordered(order.clone(), counts));
        let error = project_retained(
            &mut details(),
            &result,
            &reading(reads, failing),
            &cancellation,
        )
        .unwrap_err();
        assert!(
            matches!(&error, Error::InputsChanged { path } if path == &PathBuf::from(route("b"))),
            "finish order {order:?}: {error:?}"
        );
    }
}

#[test]
fn a_failed_path_stops_every_projection_of_a_later_path_that_has_not_started() {
    let in_order: &'static [&'static str] = &["b/index.desktop.html", "c/index.desktop.html"];
    let reads = Reads::default();
    let counts = Arc::new(Mutex::new(Vec::new()));
    let sequential = result(ordered(vec![0, 1, 2, 3], counts));
    let cancellation = active();
    project_retained(
        &mut details(),
        &sequential,
        &reading(reads.clone(), in_order),
        &cancellation,
    )
    .unwrap_err();
    assert_eq!(
        reads.routes(),
        [route("a"), route("b")],
        "one task at a time"
    );

    let overlapping: &'static [&'static str] = &["a/index.desktop.html", "c/index.desktop.html"];
    let (started, started_signal) = mpsc::channel();
    let (release_signal, release) = mpsc::channel::<()>();
    let started = Arc::new(Mutex::new(Some(started)));
    let held_started = started.clone();
    let started_signal = Mutex::new(started_signal);
    let release_signal = Mutex::new(Some(release_signal));
    let hold = Hold {
        route: route("c"),
        started,
        release: Mutex::new(release),
    };
    let schedule: Schedule = Arc::new(move |_, task| {
        let release = release_signal.lock().unwrap().take().unwrap();
        thread::scope(|scope| {
            let held = scope.spawn(|| {
                let _closes = Closes(&held_started);
                task.run(3);
            });
            started_signal
                .lock()
                .unwrap()
                .recv()
                .expect("the read of c starts before a runs");
            task.run(0);
            drop(release);
            held.join().unwrap();
            task.run(1);
            task.run(2);
        });
    });
    let reads = Reads::default();
    let overlap = result(schedule);
    let cancellation = active();
    let error = project_retained(
        &mut details(),
        &overlap,
        &holding(reads.clone(), overlapping, Some(hold)),
        &cancellation,
    )
    .unwrap_err();
    assert!(
        matches!(&error, Error::InputsChanged { path } if path == &PathBuf::from(route("a"))),
        "{error:?}"
    );
    assert_eq!(
        reads.routes(),
        [route("c"), route("a")],
        "overlapping tasks"
    );
}

#[test]
fn a_cancellation_stops_every_projection_that_has_not_started() {
    let cancelled = Unimock::new(
        CancellationMock::requested
            .each_call(matching!())
            .returns(true),
    );
    let counts = Arc::new(Mutex::new(Vec::new()));
    let before_batch = result(ordered(vec![0, 1, 2, 3], counts));
    let error =
        project_retained(&mut details(), &before_batch, &Unimock::new(()), &cancelled).unwrap_err();
    assert!(matches!(error, Error::Cancelled), "{error:?}");

    let signal = Arc::new(AtomicBool::new(false));
    let read_signal = signal.clone();
    let after_first = Unimock::new(
        CancellationMock::requested
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| read_signal.load(Ordering::SeqCst))),
    );
    let cancel_after_first: Schedule = Arc::new(move |_, task| {
        task.run(0);
        signal.store(true, Ordering::SeqCst);
        for index in 1..4 {
            task.run(index);
        }
    });
    let reads = Reads::default();
    let during_batch = result(cancel_after_first);
    let error = project_retained(
        &mut details(),
        &during_batch,
        &reading(reads.clone(), &[]),
        &after_first,
    )
    .unwrap_err();
    assert!(matches!(error, Error::Cancelled), "{error:?}");
    assert_eq!(
        reads.routes(),
        [route("a")],
        "the batch stops after its first task"
    );
}

#[test]
fn spilled_usage_projects_the_same_details_as_buffered_usage() {
    let run = |limit, spilled| {
        let (stage, writes) = if spilled {
            writer_with_spill_limit(0)
        } else {
            writer(active())
        };
        stage.write_file("static/head.html", b"head").unwrap();
        let pending = stage.comparison().unwrap();
        let mut base = UsageStore::new(pending.scratch(".before-usage", limit));
        for path in SCREENS {
            base.save(&route(path), &usage(&format!("{path} before")))
                .unwrap();
        }
        let result = result(ordered(vec![3, 2, 1, 0], Default::default()));
        let mut details = details();
        project_retained(&mut details, &result, &base, &active()).unwrap();
        for path in SCREENS {
            assert_eq!(
                details[path].workspace.as_ref().unwrap().input_changes,
                change(path)
            );
        }
        base.discard().unwrap();
        let writes = writes.lock().unwrap();
        assert_eq!(writes.reads.len(), if spilled { SCREENS.len() } else { 0 });
        assert_eq!(
            writes.sorted(),
            BTreeMap::from([("static/head.html", b"head".as_slice())])
        );
        serde_json::to_vec(&details).unwrap()
    };
    assert_eq!(run(0, true), run(16 * 1024, false));
}
