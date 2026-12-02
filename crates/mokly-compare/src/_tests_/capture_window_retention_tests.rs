//! Waiting later routes cannot spend the capacity of an earlier retained view.

use std::sync::atomic::Ordering;

use mokly_graph::collection::ComparisonCollectorMock;
use unimock::{MockFn, Unimock, matching};

use crate::capture_window_fixture::{self, Schedule};

use super::Collector;

#[test]
fn a_full_out_of_order_buffer_preserves_the_original_route_order_retention_subset() {
    let full = capture_window_fixture::fixture(false);
    let mut all = Collector::new(usize::MAX);
    full.generation.collect_comparison(&mut all).unwrap();
    let charges: Vec<_> = all
        .views
        .iter()
        .map(|(route, view)| view.charge(route))
        .collect();
    assert_eq!(charges.len(), 4);
    assert!(charges.iter().all(|charge| *charge > 0));
    let bound = all.fixed + charges[1] + charges[2] + charges[3];
    assert!(charges[0] + charges[1] > bound - all.fixed);
    assert!(charges[0] + charges[2] + charges[3] <= bound - all.fixed);
    let fixture = capture_window_fixture::fixture(true);
    let mut collector = Collector::new(bound);
    fixture
        .generation
        .collect_comparison(&mut collector)
        .unwrap();
    assert!(
        fixture.filled.load(Ordering::SeqCst),
        "later completed inputs must fit the exact byte budget while route zero waits"
    );
    assert!(collector.fixed + collector.retained <= bound);
    assert_eq!(
        collector
            .views
            .keys()
            .map(String::as_str)
            .collect::<Vec<_>>(),
        ["0/index.html", "2/index.html", "3/index.html"]
    );
    for (route, view) in collector.views {
        assert_eq!(
            view.document.restore().unwrap().bytes,
            all.views[&route].document.restore().unwrap().bytes
        );
    }
}

#[test]
fn completion_order_keeps_the_same_views_with_and_without_a_summary_trim() {
    let mut all = Collector::new(usize::MAX);
    capture_window_fixture::fixture(false)
        .generation
        .collect_comparison(&mut all)
        .unwrap();
    let bound = all.fixed
        + all.views["0/index.html"].charge("0/index.html")
        + all.views["1/index.html"].charge("1/index.html");
    for (warnings, expected) in [
        (&[][..], &["0/index.html", "1/index.html"][..]),
        (&[2, 3][..], &["0/index.html"][..]),
    ] {
        let collect = |schedule| {
            let fixture = capture_window_fixture::fixture_with(schedule, warnings);
            let mut collector = Collector::new(bound);
            fixture
                .generation
                .collect_comparison(&mut collector)
                .unwrap();
            assert!(collector.fixed + collector.retained <= bound);
            (collector.views.into_keys().collect::<Vec<_>>(), fixture)
        };
        let (ordered, _) = collect(Schedule::Ordered);
        let (out_of_order, fixture) = collect(Schedule::HoldFirstUntilCompletion(1));
        assert!(fixture.filled.load(Ordering::SeqCst));
        assert_eq!(
            &ordered[..],
            expected,
            "kept routes in completion order with warnings at {warnings:?}"
        );
        assert_eq!(&out_of_order[..], expected);
    }
}

#[test]
fn a_view_that_cannot_fit_releases_its_slot_and_keeps_its_warning() {
    let schedule = Schedule::ObserveRefill { after: 1 };
    let fixture = capture_window_fixture::fixture_with(schedule, &[1]);
    let mut default_collector = Unimock::new(
        ComparisonCollectorMock::collect
            .each_call(matching!(_, _))
            .answers(&|_, _, _| Ok(()))
            .n_times(4),
    );
    fixture
        .generation
        .collect_comparison(&mut default_collector)
        .unwrap();
    assert!(
        !fixture.refilled.load(Ordering::SeqCst),
        "a collector with unknown capacity holds the slot until the earlier route finishes"
    );

    let mut all = Collector::new(usize::MAX);
    capture_window_fixture::fixture(false)
        .generation
        .collect_comparison(&mut all)
        .unwrap();
    let bound = all.fixed + all.views["0/index.html"].charge("0/index.html");
    assert!(all.views["1/index.html"].charge("1/index.html") > bound - all.fixed);

    let fixture = capture_window_fixture::fixture_with(schedule, &[1]);
    let mut collector = Collector::new(bound);
    let summary = fixture
        .generation
        .collect_comparison(&mut collector)
        .unwrap();
    assert_eq!(
        summary
            .warnings
            .iter()
            .map(|warning| warning.message.as_str())
            .collect::<Vec<_>>(),
        ["warning 1"]
    );
    assert!(
        fixture.refilled.load(Ordering::SeqCst),
        "route 2 must start while route 0 is still pending"
    );
}

#[test]
fn a_dropped_view_refills_its_slot_while_waiting_views_exceed_the_room() {
    let lengths = [128, 4096, 4096, 16_384, 128];
    let mut all = Collector::new(usize::MAX);
    capture_window_fixture::fixture_with_lengths(Schedule::Ordered, &[], &lengths)
        .generation
        .collect_comparison(&mut all)
        .unwrap();
    let [first, waiting_one, waiting_two, oversized, last] = all
        .views
        .iter()
        .map(|(route, view)| view.charge(route))
        .collect::<Vec<_>>()
        .try_into()
        .unwrap();
    let room = first + waiting_one + last;
    assert!(waiting_one <= room && waiting_two <= room);
    assert!(waiting_one + waiting_two > room);
    assert!(oversized > room);
    assert!(waiting_two > last);

    let schedule = Schedule::ObserveRefill { after: 3 };
    let fixture = capture_window_fixture::fixture_with_lengths(schedule, &[], &lengths);
    let mut collector = Collector::new(all.fixed + room);
    fixture
        .generation
        .collect_comparison(&mut collector)
        .unwrap();
    assert_eq!(
        collector
            .views
            .keys()
            .map(String::as_str)
            .collect::<Vec<_>>(),
        ["0/index.html", "1/index.html", "4/index.html"]
    );
    assert!(
        fixture.refilled.load(Ordering::SeqCst),
        "route 4 must start while route 0 waits and routes 1 and 2 exceed the room"
    );
}
