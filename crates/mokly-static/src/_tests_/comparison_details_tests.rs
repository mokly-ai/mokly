//! Workspace projections run as scheduled tasks and keep the sequential result and error.

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use mokly_model::public_detail::InputChange;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use super::comparison_details_support::{
    PATHS, Reads, SCREENS, Schedule, details, reading, result, route, unread,
};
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
        if order == [0, 1, 2, 3] {
            assert_eq!(reads.routes(), [route("a"), route("b")], "later paths skip");
        }
    }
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
