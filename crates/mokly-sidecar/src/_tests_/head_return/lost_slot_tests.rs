//! A slot that lost its process blocks no usable context and hides no stop.

use std::sync::Arc;
use std::thread;

use crate::error::{Error, Result};
use crate::pool::{Pool, SidecarPool};
use crate::pool_recycle::replace;
use crate::pool_state::Hold;

use super::process::Mode;
use super::support::{Event, Gate, Harness, css};

#[test]
fn a_context_that_never_reached_a_lost_slot_uses_another_one() {
    let harness = Harness::fault(2, &[Mode::Retired, Mode::IdleShutdown], Event::Reap(0));
    let pool = &harness.pool;
    pool.request(css("/base", "live")).unwrap();
    pool.request(css("/other", "other")).unwrap();
    pool.request(css("/head", "new")).unwrap_err();
    pool.request(css("/other", "new")).unwrap();
    let live = pool.request(css("/base", "live"));
    pool.shutdown().unwrap();
    assert!(
        matches!(&live, Err(Error::Unavailable { part }) if part == "PostCSS context worker"),
        "{live:?}"
    );
}

#[test]
fn a_context_that_moved_away_from_its_first_slot_survives_a_failed_switch() {
    let modes = [Mode::Base, Mode::Retired, Mode::Hello, Mode::IdleShutdown];
    let harness = Harness::fault(2, &modes, Event::Reap(1));
    let pool = &harness.pool;
    pool.request(css("/base", "moved")).unwrap();
    pool.schedule_head_return();
    pool.request(css("/other", "other")).unwrap();
    assert!(pool.maintain_head_return().unwrap());
    pool.request(css("/base", "moved")).unwrap_err();
    pool.request(css("/base", "moved")).unwrap();
    pool.shutdown().unwrap();
}

#[test]
fn a_context_whose_process_ended_leaves_a_lost_slot() {
    let modes = [Mode::IdleShutdown, Mode::Unconfirmed, Mode::Foreground];
    let harness = Harness::fault(2, &modes, Event::Reap(1));
    let pool = &harness.pool;
    pool.request(css("/base", "ended")).unwrap();
    pool.release_idle().unwrap();
    pool.request(css("/base", "live")).unwrap();
    pool.release_idle().unwrap_err();
    let live = pool.request(css("/base", "live"));
    pool.request(css("/base", "ended")).unwrap();
    pool.abort().unwrap();
    assert!(
        matches!(&live, Err(Error::Unavailable { part }) if part == "PostCSS context worker"),
        "{live:?}"
    );
}

#[test]
fn the_end_of_one_process_keeps_a_live_context_of_another_slot() {
    let modes = [Mode::Base, Mode::Retired, Mode::IdleShutdown];
    let harness = Harness::fault(2, &modes, Event::Reap(1));
    let pool = &harness.pool;
    pool.request(css("/first", "first")).unwrap();
    pool.request(css("/second", "live")).unwrap();
    pool.request(css("/third", "third")).unwrap();
    pool.request(css("/fourth", "fourth")).unwrap_err();
    let live = pool.request(css("/second", "live"));
    pool.shutdown().unwrap();
    assert!(
        matches!(&live, Err(Error::Unavailable { part }) if part == "PostCSS context worker"),
        "{live:?}"
    );
}

#[test]
fn a_failed_request_ends_the_hold_of_each_context_of_its_process() {
    let harness = Harness::fault(1, &[Mode::Foreground], Event::Request(0, "failing".into()));
    let pool = &harness.pool;
    pool.request(css("/base", "ended")).unwrap();
    assert_eq!(pool.lock().affinity["ended"].hold, Hold::Live);
    pool.request(css("/base", "failing")).unwrap_err();
    assert_eq!(pool.lock().affinity["ended"].hold, Hold::Reserved);
    pool.abort().unwrap();
}

#[test]
fn a_failed_kill_leaves_each_context_on_its_slot() {
    let harness = Harness::fault(1, &[Mode::Foreground], Event::Kill(0));
    let pool = &harness.pool;
    pool.request(css("/base", "held")).unwrap();
    let control = pool.lock().controls[&0].clone();
    replace(&pool.state, 0, control.as_ref()).unwrap_err();
    assert_eq!(pool.lock().affinity["held"].hold, Hold::Live);
    replace(&pool.state, 0, control.as_ref()).unwrap();
    assert_eq!(pool.lock().affinity["held"].hold, Hold::Reserved);
    drop(control);
    pool.abort().unwrap();
}

#[test]
fn a_late_answer_does_not_hold_a_reused_context_on_another_slot() {
    let gates = Arc::new([Gate::default(), Gate::default()]);
    let blocked = gates.clone();
    let start = Event::Spawn(1, "/base".into());
    let failing = start.clone();
    let harness = Harness::fault_with_hook(
        2,
        &[Mode::Foreground, Mode::Foreground],
        start,
        Arc::new(move |event| {
            if event == Event::Request(0, "reused".into()) {
                blocked[0].block();
            }
            if event == failing {
                blocked[1].block();
            }
        }),
    );
    let pool = harness.pool.clone();
    let first = thread::spawn(move || pool.request(css("/base", "reused")));
    gates[0].entered();
    harness.pool.release_context("reused");
    let pool = harness.pool.clone();
    let second = thread::spawn(move || pool.request(css("/base", "reused")));
    gates[1].entered();
    gates[0].open();
    first.join().unwrap().unwrap();
    gates[1].open();
    second.join().unwrap().unwrap_err();
    // A context that stays on the slot that did not start would wait without end.
    assert!(!harness.pool.lock().affinity.contains_key("reused"));
    harness.pool.request(css("/base", "reused")).unwrap();
    harness.pool.request(css("/other", "next")).unwrap();
    harness.pool.abort().unwrap();
}

#[test]
fn a_stop_after_the_last_slot_is_lost_counts_as_a_stop() {
    let stops: [fn(&Pool) -> Result<()>; 3] = [
        |pool| pool.abort(),
        |pool| pool.shutdown(),
        |pool| pool.cancel_requests(),
    ];
    for stop in stops {
        let harness = Harness::fault(1, &[Mode::Unconfirmed], Event::Reap(0));
        harness.pool.request(css("/base", "base")).unwrap();
        harness.pool.release_idle().unwrap_err();
        assert!(harness.pool.lock().exhausted);
        stop(&harness.pool).unwrap();
        let state = harness.pool.lock();
        assert!(state.stopped && !state.exhausted);
    }
}
