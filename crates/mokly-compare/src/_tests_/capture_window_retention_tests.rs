//! Waiting later routes cannot spend the capacity of an earlier retained view.

use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use mokly_graph::collection::ComparisonCollectorMock;
use mokly_graph::workers::RenderWorkersMock;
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
            .iter()
            .map(|(route, _)| route.as_str())
            .collect::<Vec<_>>(),
        ["0/index.html", "2/index.html", "3/index.html"]
    );
    for (route, view) in collector.views {
        let (_, original) = all
            .views
            .iter()
            .find(|(original, _)| original == &route)
            .unwrap();
        assert_eq!(
            view.document.restore().unwrap().bytes,
            original.document.restore().unwrap().bytes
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
    let bound =
        all.fixed + all.views[0].1.charge("0/index.html") + all.views[1].1.charge("1/index.html");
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
            (
                collector
                    .views
                    .into_iter()
                    .map(|(route, _)| route)
                    .collect::<Vec<_>>(),
                fixture,
            )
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
    let bound = all.fixed + all.views[0].1.charge("0/index.html");
    assert!(all.views[1].1.charge("1/index.html") > bound - all.fixed);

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
            .map(|warning| warning.message.joined())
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
            .iter()
            .map(|(route, _)| route.as_str())
            .collect::<Vec<_>>(),
        ["0/index.html", "1/index.html", "4/index.html"]
    );
    assert!(
        fixture.refilled.load(Ordering::SeqCst),
        "route 4 must start while route 0 waits and routes 1 and 2 exceed the room"
    );
}

#[test]
fn a_delayed_report_releases_an_oversized_views_slot_at_its_turn() {
    let lengths = [128, 16_384, 128, 128, 4096, 3500];
    let mut all = Collector::new(usize::MAX);
    capture_window_fixture::fixture_with_lengths(Schedule::Ordered, &[], &lengths)
        .generation
        .collect_comparison(&mut all)
        .unwrap();
    let [first, oversized, second, third, waiting_one, waiting_two] = all
        .views
        .iter()
        .map(|(route, view)| view.charge(route))
        .collect::<Vec<_>>()
        .try_into()
        .unwrap();
    let room = first + second + third + waiting_one;
    assert!(oversized > room);
    assert!(waiting_two <= third + waiting_one);
    assert!(waiting_two > third);

    let releases = Arc::new(Mutex::new(None));
    let observed = releases.clone();
    let workers = Unimock::new((
        RenderWorkersMock::capture_parallelism
            .some_call(matching!())
            .returns(6_usize),
        RenderWorkersMock::capture_window
            .some_call(matching!(6, _, _))
            .answers_arc(Arc::new(move |_, _, task, consumer| {
                for index in 0..6 {
                    assert!(consumer.admit(index));
                }
                task.run(1);
                for index in [2, 0, 4] {
                    task.run(index);
                    consumer.complete(index);
                }
                task.run(5);
                let waiting_released = consumer.complete(5);
                let oversized_released = consumer.complete(1);
                *observed.lock().unwrap() = Some((waiting_released, oversized_released));
                task.run(3);
                consumer.complete(3);
            })),
    ));
    let generation = capture_window_fixture::generation(Arc::new(workers), &[], &lengths, |_| {});
    let mut collector = Collector::new(all.fixed + room);
    generation.collect_comparison(&mut collector).unwrap();
    assert_eq!(
        collector
            .views
            .iter()
            .map(|(route, _)| route.as_str())
            .collect::<Vec<_>>(),
        [
            "0/index.html",
            "2/index.html",
            "3/index.html",
            "4/index.html"
        ]
    );
    assert_eq!(
        *releases.lock().unwrap(),
        Some((false, true)),
        "the oversized view must release its slot on its own report while other views wait"
    );
}
