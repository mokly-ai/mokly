//! A waiting root holds no process and never blocks a different source root.

use crate::methods::{Call, Hello};
use crate::pool::SidecarPool;
use crate::wire::MethodResult;

use super::support::{Harness, Outcome};

#[test]
fn root_bound_waits_before_slot_acquire_and_other_roots_run() {
    let harness = Harness::new(Outcome::Success);
    let _bound = harness.pool.bound_calls_per_root(1);
    let first = harness.start(0, "/head");
    assert_eq!(harness.events.recv().unwrap(), 0);
    let second = harness.start(1, "/head");
    let pending = harness.pending(2);
    let other = harness.start(2, "/base");
    let mut seen = Vec::new();
    while !seen.contains(&2) {
        seen.push(harness.events.recv().unwrap());
    }
    let slots = harness.pool.lock().slots.len();
    harness.release(2);
    assert!(matches!(other.join().unwrap(), Ok(MethodResult::Empty)));
    harness.release(0);
    assert!(matches!(first.join().unwrap(), Ok(MethodResult::Empty)));
    if !seen.contains(&1) {
        seen.push(harness.events.recv().unwrap());
    }
    harness.release(1);
    assert!(matches!(second.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(
        pending,
        (1, 1),
        "the root waiter must not acquire a slot ticket"
    );
    assert_eq!(slots, 2);
    assert_eq!(seen, [2, 1]);
}

#[test]
fn root_bound_of_two_admits_two_calls_and_queues_the_third() {
    let harness = Harness::new(Outcome::Success);
    let _bound = harness.pool.bound_calls_per_root(2);
    let first = harness.start(0, "/head");
    assert_eq!(harness.pending(1), (0, 1));
    let second = harness.start(1, "/head");
    assert_eq!(
        harness.pending(2),
        (0, 2),
        "both calls must acquire slot tickets under a bound of two"
    );
    let mut admitted = [
        harness.events.recv().unwrap(),
        harness.events.recv().unwrap(),
    ];
    admitted.sort_unstable();
    assert_eq!(admitted, [0, 1]);

    let third = harness.start(2, "/head");
    assert_eq!(
        harness.pending(3),
        (1, 2),
        "the third call must wait before taking a slot ticket"
    );
    harness.release(0);
    assert!(matches!(first.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(harness.events.recv().unwrap(), 2);
    harness.release_all();
    for call in [second, third] {
        assert!(matches!(call.join().unwrap(), Ok(MethodResult::Empty)));
    }
}

#[test]
fn calls_without_a_source_root_share_the_launch_root_bound() {
    let harness = Harness::new(Outcome::Success);
    let _bound = harness.pool.bound_calls_per_root(1);
    let first = harness.start(0, "/head");
    assert_eq!(harness.events.recv().unwrap(), 0);
    let second = harness.start_call(Call::Hello(Hello {
        capture: None,
        timings: false,
    }));
    let pending = harness.pending(2);
    harness.release(0);
    assert!(matches!(first.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(harness.events.recv().unwrap(), 1);
    harness.release(1);
    assert!(matches!(second.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(pending, (1, 1));
}
