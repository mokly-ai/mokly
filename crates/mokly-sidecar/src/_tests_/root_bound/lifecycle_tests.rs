//! Every exit releases admission, and guard changes and stops wake waiters.

use std::path::Path;

use crate::error::Error;
use crate::methods::Call;
use crate::pool::SidecarPool;
use crate::wire::MethodResult;

use super::support::{Harness, Outcome};

#[test]
fn failing_calls_release_root_admission() {
    check_release(Outcome::Failure);
}

#[test]
fn panicking_calls_release_root_admission() {
    check_release(Outcome::Panic);
}

fn check_release(outcome: Outcome) {
    let harness = Harness::new(outcome);
    let _bound = harness.pool.bound_calls_per_root(1);
    let first = harness.start(0, "/head");
    assert_eq!(harness.events.recv().unwrap(), 0);
    let active = harness
        .pool
        .lock()
        .root_calls
        .active
        .get(Path::new("/head"))
        .copied();
    let next = harness.start(1, "/head");
    let pending = harness.pending(2);
    harness.release(0);
    let result = first.join();
    let failed_as_expected = match outcome {
        Outcome::Failure => {
            matches!(result, Ok(Err(Error::Unavailable { part })) if part == "injected call")
        }
        Outcome::Panic => {
            result.unwrap_err().downcast_ref::<&str>() == Some(&"injected call panic")
        }
        Outcome::Success => unreachable!(),
    };
    assert_eq!(harness.events.recv().unwrap(), 1);
    let next_active = harness
        .pool
        .lock()
        .root_calls
        .active
        .get(Path::new("/head"))
        .copied();
    harness.release(1);
    assert!(matches!(next.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(active, Some(1));
    assert_eq!(pending, (1, 1));
    assert_eq!(next_active, Some(1));
    assert!(failed_as_expected);
    assert!(harness.pool.lock().root_calls.active.is_empty());
}

#[test]
fn dropping_the_last_guard_wakes_a_waiting_call() {
    let harness = Harness::new(Outcome::Success);
    let bound = harness.pool.bound_calls_per_root(1);
    let first = harness.start(0, "/head");
    assert_eq!(harness.events.recv().unwrap(), 0);
    let second = harness.start(1, "/head");
    let pending = harness.pending(2);
    drop(bound);
    assert_eq!(harness.events.recv().unwrap(), 1);
    harness.release_all();
    assert!(matches!(first.join().unwrap(), Ok(MethodResult::Empty)));
    assert!(matches!(second.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(pending, (1, 1));
}

#[test]
fn pool_stop_wakes_root_waiters_and_shutdown_bypasses_the_bound() {
    for shutdown in [false, true] {
        let harness = Harness::new(Outcome::Success);
        let _bound = harness.pool.bound_calls_per_root(1);
        let first = harness.start(0, "/head");
        assert_eq!(harness.events.recv().unwrap(), 0);
        let second = harness.start(1, "/head");
        let pending = harness.pending(2);
        let stopped = if shutdown {
            harness
                .pool
                .request(Call::Shutdown(Default::default()))
                .map(|_| ())
        } else {
            harness.pool.abort()
        };
        let queued = if pending == (1, 1) {
            let queued = second.join().unwrap();
            harness.release_all();
            queued
        } else {
            harness.release_all();
            second.join().unwrap()
        };
        stopped.unwrap();
        assert!(matches!(queued, Err(Error::Cancelled)));
        assert!(matches!(first.join().unwrap(), Err(Error::Cancelled)));
        assert_eq!(pending, (1, 1));
    }
}

#[test]
fn overlapping_guards_keep_the_smallest_bound_and_drop_in_either_order() {
    for older_first in [false, true] {
        let harness = Harness::new(Outcome::Success);
        let first = harness.start(0, "/head");
        assert_eq!(harness.events.recv().unwrap(), 0);
        let mut older = Some(harness.pool.bound_calls_per_root(1));
        let mut newer = Some(harness.pool.bound_calls_per_root(2));
        let second = harness.start(1, "/head");
        let pending = harness.pending(2);
        let initial: Vec<_> = harness
            .pool
            .lock()
            .root_calls
            .bounds
            .values()
            .copied()
            .collect();
        if older_first {
            older.take();
        } else {
            newer.take();
        }
        let remaining: Vec<_> = harness
            .pool
            .lock()
            .root_calls
            .bounds
            .values()
            .copied()
            .collect();
        older.take();
        newer.take();
        assert_eq!(harness.events.recv().unwrap(), 1);
        let third = harness.start(2, "/head");
        assert_eq!(harness.events.recv().unwrap(), 2);
        harness.release_all();
        for call in [first, second, third] {
            assert!(matches!(call.join().unwrap(), Ok(MethodResult::Empty)));
        }
        assert_eq!(pending, (1, 1));
        assert_eq!(initial, [1, 2]);
        assert_eq!(remaining, [if older_first { 2 } else { 1 }]);
        assert!(harness.pool.lock().root_calls.bounds.is_empty());
    }
}

#[test]
fn dropping_the_tighter_guard_wakes_a_call_under_the_remaining_bound() {
    let harness = Harness::new(Outcome::Success);
    let tighter = harness.pool.bound_calls_per_root(1);
    let _looser = harness.pool.bound_calls_per_root(2);
    let first = harness.start(0, "/head");
    assert_eq!(harness.events.recv().unwrap(), 0);
    let second = harness.start(1, "/head");
    assert_eq!(harness.pending(2), (1, 1));

    drop(tighter);
    let remaining: Vec<_> = harness
        .pool
        .lock()
        .root_calls
        .bounds
        .values()
        .copied()
        .collect();
    assert_eq!(
        remaining,
        [2],
        "dropping the tighter guard must restore the two-call bound"
    );
    assert_eq!(harness.events.recv().unwrap(), 1);

    let third = harness.start(2, "/head");
    assert_eq!(harness.pending(3), (1, 2));
    harness.release(0);
    assert!(matches!(first.join().unwrap(), Ok(MethodResult::Empty)));
    assert_eq!(harness.events.recv().unwrap(), 2);
    harness.release_all();
    for call in [second, third] {
        assert!(matches!(call.join().unwrap(), Ok(MethodResult::Empty)));
    }
}
