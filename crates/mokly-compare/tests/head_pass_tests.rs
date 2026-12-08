//! Head-only view passes read and write the current generation in route order.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use mokly_compare::error::Error;
use mokly_graph::error::GraphError;
use mokly_graph::workers::ThreadWorkers;
use mokly_model::runtime_diagnostic::RuntimeCode;

#[expect(dead_code, reason = "the fixture module exposes preparation helpers")]
mod engine_support;
mod head_pass_support;
#[path = "head_pass_tests/records.rs"]
mod records;
#[expect(
    dead_code,
    reason = "the pass fixture also serves the comparison tests"
)]
#[path = "build_pass_tests/support.rs"]
mod support;

use head_pass_support::overlap::{Overlap, Read, hold};
use head_pass_support::{
    CancelledWorkers, Counts, Event, Events, FailingWrites, HeadWrites, broken, composed, engine,
    five_pages, head_pass, paragraph, probe, runtime_codes, two_pages,
};
use support::prepare_with_composers;

#[test]
fn head_pass_writes_route_order_inside_the_bounded_window() {
    let fixture = five_pages();
    let events = Events::default();
    let sides = prepare_with_composers(&fixture, probe(&events));
    let sink = HeadWrites {
        routes: Mutex::new(Vec::new()),
        pages: Mutex::new(Vec::new()),
        events: events.clone(),
    };

    let result = head_pass(&engine(), &sides[1], &sink, None);
    assert!(result.is_ok(), "head pass failed: {result:?}");
    let events = events.lock().unwrap().clone();
    let write_a = events
        .iter()
        .position(|event| *event == Event::Write("a/index.html".into()))
        .unwrap_or(usize::MAX);
    let compose_c = events
        .iter()
        .position(|event| *event == Event::Compose("c".into()))
        .unwrap_or(usize::MAX);
    assert!(write_a < compose_c, "events were {events:?}");
    assert_eq!(
        sink.routes.lock().unwrap().clone(),
        [
            "a/index.html",
            "b/index.html",
            "c/index.html",
            "d/index.html",
            "e/index.html"
        ]
    );
    let pages = sink.pages.lock().unwrap().clone();
    let written: Vec<&str> = pages.iter().map(|page| paragraph(page)).collect();
    assert_eq!(written, ["a", "b", "c", "d", "e"], "pages were {pages:?}");
}

#[test]
fn head_pass_starts_the_second_read_before_the_first_read_ends() {
    let fixture = two_pages();
    let overlap = Arc::new(Overlap::default());
    let workers = Arc::new(ThreadWorkers::new(2).unwrap());
    let sides = support::prepare_with_workers(&fixture, workers, 4 * 1024 * 1024, hold(&overlap));
    let sink = HeadWrites::default();

    let summary = head_pass(&engine(), &sides[1], &sink, None).unwrap();
    assert_eq!(summary.documents, 2);
    let reads = overlap.reads();
    let order: Vec<Read> = reads.iter().map(|(read, _)| *read).collect();
    assert_eq!(
        order,
        [Read::Start, Read::Start, Read::End, Read::End],
        "reads were {reads:?}"
    );
    let mut started: Vec<&str> = reads
        .iter()
        .filter(|(read, _)| *read == Read::Start)
        .map(|(_, path)| path.as_str())
        .collect();
    started.sort_unstable();
    assert_eq!(started, ["a", "b"]);
    assert_eq!(
        sink.routes.lock().unwrap().clone(),
        ["a/index.html", "b/index.html"]
    );
}

#[test]
fn head_pass_reads_every_view_and_reports_head_failures_in_route_order() {
    let fixture = five_pages();
    fixture.edit("specs/b.page.html", &broken("b-missing"));
    fixture.edit("specs/d.page.html", &broken("d-missing"));
    let events = Events::default();
    let sides = prepare_with_composers(&fixture, probe(&events));
    let sink = HeadWrites {
        routes: Mutex::new(Vec::new()),
        pages: Mutex::new(Vec::new()),
        events: events.clone(),
    };

    let result = head_pass(&engine(), &sides[1], &sink, None);
    let messages: Vec<String> = match &result {
        Err(Error::Graph {
            source: GraphError::Attempt { failures, .. },
        }) => failures.iter().map(ToString::to_string).collect(),
        _ => Vec::new(),
    };
    assert_eq!(messages.len(), 2, "{result:?}");
    assert!(messages[0].contains("b-missing.svg"), "{messages:?}");
    assert!(messages[1].contains("d-missing.svg"), "{messages:?}");
    let written = sink.routes.lock().unwrap().clone();
    assert!(
        written.iter().all(|route| route.as_str() < "b/index.html"),
        "no page at or after the first failing route is written: {written:?}"
    );
    assert_eq!(composed(&events), ["a", "b", "c", "d", "e"]);
}

#[test]
fn head_pass_stops_after_a_write_failure_and_prioritizes_head_failures() {
    let fixture = five_pages();
    let events = Events::default();
    let sides = prepare_with_composers(&fixture, probe(&events));
    let sink = FailingWrites {
        events: events.clone(),
        writes: Mutex::new(0),
        fail_at: 2,
    };
    let result = head_pass(&engine(), &sides[1], &sink, None);
    assert!(
        matches!(result, Err(Error::ViewOutput { .. })),
        "{result:?}"
    );
    let writes: Vec<Event> = sink
        .events
        .lock()
        .unwrap()
        .iter()
        .filter(|event| matches!(event, Event::Write(_)))
        .cloned()
        .collect();
    assert_eq!(writes, [Event::Write("a/index.html".into())]);
    assert_eq!(composed(&events), ["a", "b", "c", "d", "e"]);

    let fixture = five_pages();
    fixture.edit("specs/e.page.html", &broken("e-missing"));
    let events = Events::default();
    let sides = prepare_with_composers(&fixture, probe(&events));
    let sink = FailingWrites {
        events: events.clone(),
        writes: Mutex::new(0),
        fail_at: 2,
    };
    let result = head_pass(&engine(), &sides[1], &sink, None);
    assert!(
        matches!(
            &result,
            Err(Error::Graph {
                source: GraphError::Attempt { failures, .. }
            }) if failures.len() == 1 && failures[0].to_string().contains("e-missing.svg")
        ),
        "{result:?}"
    );
    assert_eq!(composed(&events), ["a", "b", "c", "d", "e"]);
}

#[test]
fn head_pass_cancellation_composes_and_writes_no_view() {
    let fixture = five_pages();
    let cancelled = Arc::new(AtomicBool::new(false));
    let workers = Arc::new(CancelledWorkers {
        inner: ThreadWorkers::new(1).unwrap(),
        cancelled: cancelled.clone(),
    });
    let events = Events::default();
    let sides = support::prepare_with_workers(&fixture, workers, 4 * 1024 * 1024, probe(&events));
    cancelled.store(true, Ordering::Release);
    let sink = HeadWrites {
        routes: Mutex::new(Vec::new()),
        pages: Mutex::new(Vec::new()),
        events: events.clone(),
    };

    let result = head_pass(&engine(), &sides[1], &sink, None);
    let mut codes = runtime_codes(&result);
    codes.dedup();
    assert_eq!(codes, [Some(RuntimeCode::Cancelled)], "{result:?}");
    assert_eq!(*events.lock().unwrap(), Vec::<Event>::new());
    assert!(sink.routes.lock().unwrap().is_empty());
}

#[test]
fn head_pass_reports_successful_reads_only_to_progress() {
    let fixture = five_pages();
    fixture.edit("specs/c.page.html", &broken("c-missing"));
    let sides = support::prepare(&fixture);
    let sink = HeadWrites::default();
    let progress = Counts::default();

    let result = head_pass(&engine(), &sides[1], &sink, Some(&progress));
    assert!(
        matches!(
            &result,
            Err(Error::Graph {
                source: GraphError::Attempt { .. }
            })
        ),
        "{result:?}"
    );
    assert_eq!(*progress.0.lock().unwrap(), [1, 1, 1, 1]);
}
