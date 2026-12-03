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
    let pending = harness.pending();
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
fn calls_without_a_source_root_share_the_launch_root_bound() {
    let harness = Harness::new(Outcome::Success);
    let _bound = harness.pool.bound_calls_per_root(1);
    let first = harness.start(0, "/head");
    assert_eq!(harness.events.recv().unwrap(), 0);
    let second = harness.start_call(Call::Hello(Hello {
        capture: None,
        timings: false,
    }));
    let pending = harness.pending();
    harness.release(0);
    assert!(matches!(first.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(harness.events.recv().unwrap(), 1);
    harness.release(1);
    assert!(matches!(second.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(pending, (1, 1));
}
