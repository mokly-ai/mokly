//! Workspace projections run as scheduled tasks and keep the sequential result and error.

use std::path::PathBuf;
use std::sync::{Arc, Mutex, mpsc};
use std::thread;

use mokly_model::public_detail::InputChange;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use super::comparison_details_bases::{Hold, Reads, holding, reading, unread};
use super::comparison_details_support::{PATHS, SCREENS, Schedule, details, result, route};
use crate::comparison_details::current;
use crate::error::Error;
use crate::stage_support::active;
use crate::transaction::CancellationMock;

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
    let result = result(
        reading(reads.clone(), &[]),
        ordered(vec![3, 2, 1, 0], counts.clone()),
    );
    let mut details = details();
    current(&mut details, &result, &cancellation).unwrap();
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
        let result = result(
            reading(reads.clone(), failing),
            ordered(order.clone(), counts),
        );
        let error = current(&mut details(), &result, &cancellation).unwrap_err();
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
    let sequential = result(
        reading(reads.clone(), in_order),
        ordered(vec![0, 1, 2, 3], counts),
    );
    let cancellation = active();
    current(&mut details(), &sequential, &cancellation).unwrap_err();
    assert_eq!(
        reads.routes(),
        [route("a"), route("b")],
        "one task at a time"
    );

    let overlapping: &'static [&'static str] = &["a/index.desktop.html", "c/index.desktop.html"];
    let (started, started_signal) = mpsc::channel();
    let (release_signal, release) = mpsc::channel();
    let started_signal = Mutex::new(started_signal);
    let hold = Hold {
        route: route("c"),
        started,
        release: Mutex::new(release),
    };
    let schedule: Schedule = Arc::new(move |_, task| {
        thread::scope(|scope| {
            let held = scope.spawn(|| task.run(3));
            started_signal.lock().unwrap().recv().unwrap();
            task.run(0);
            release_signal.send(()).unwrap();
            held.join().unwrap();
            task.run(1);
            task.run(2);
        });
    });
    let reads = Reads::default();
    let overlap = result(holding(reads.clone(), overlapping, Some(hold)), schedule);
    let cancellation = active();
    let error = current(&mut details(), &overlap, &cancellation).unwrap_err();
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
fn a_cancelled_command_projects_nothing_more_and_reports_the_cancellation() {
    let cancelled = Unimock::new(
        CancellationMock::requested
            .each_call(matching!())
            .returns(true),
    );
    let counts = Arc::new(Mutex::new(Vec::new()));
    let result = result(unread(), ordered(vec![0, 1, 2, 3], counts));
    let error = current(&mut details(), &result, &cancelled).unwrap_err();
    assert!(matches!(error, Error::Cancelled), "{error:?}");
}
