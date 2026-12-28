//! Idle release, recycle, and the root switch keep a process under the stop rules, and its
//! slot out of use, until the exit is confirmed.

use std::sync::{Arc, Mutex};
use std::thread;

use crate::error::{Error, Result};
use crate::pool::{Pool, SidecarPool};

use super::process::Mode;
use super::support::{Event, Gate, Harness, css};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum End {
    Idle,
    Recycle,
    RootSwitch,
}

const ENDS: [End; 3] = [End::Idle, End::Recycle, End::RootSwitch];

impl End {
    /// End the process of slot 0, whose root is `/base`.
    fn run(self, pool: &Pool) -> Result<()> {
        match self {
            Self::Idle => pool.release_idle(),
            Self::Recycle => {
                let limit = pool.render_limit().unwrap();
                pool.lock().slots[0].as_mut().unwrap().renders = limit;
                pool.request(css("/base", "base")).map(|_| ())
            }
            Self::RootSwitch => pool.request(css("/head", "head")).map(|_| ()),
        }
    }
}

/// A pool of `modes` whose hook holds each wait for the exit of process `held`.
fn blocked(size: usize, modes: &[Mode], held: usize) -> (Harness, Arc<Gate>) {
    let gate = Arc::new(Gate::default());
    let exit = gate.clone();
    let harness = Harness::new(
        size,
        modes,
        Arc::new(move |event| {
            if event == Event::Reap(held) {
                exit.block();
            }
        }),
    );
    (harness, gate)
}

#[test]
fn a_forced_stop_reaches_a_process_while_its_planned_end_waits() {
    for end in ENDS {
        let mode = match end {
            End::RootSwitch => Mode::Base,
            End::Idle | End::Recycle => Mode::Retired,
        };
        let (harness, gate) = blocked(1, &[mode], 0);
        harness.pool.request(css("/base", "base")).unwrap();
        let pool = harness.pool.clone();
        let ending = thread::spawn(move || end.run(&pool));
        gate.entered();
        let waited = harness.events.read().len();
        harness.pool.abort().unwrap();
        let forced = harness.events.read()[waited..].to_vec();
        gate.open();
        let outcome = ending.join().unwrap();
        assert_eq!(forced, [Event::Kill(0)], "{end:?}");
        assert!(harness.pool.lock().controls.is_empty(), "{end:?}");
        match end {
            End::Idle => outcome.unwrap(),
            End::Recycle | End::RootSwitch => {
                assert!(matches!(outcome, Err(Error::Cancelled)), "{end:?}");
            }
        }
    }
}

#[test]
fn a_forced_stop_reaches_each_released_process_that_waits_for_its_turn() {
    let (harness, gate) = blocked(2, &[Mode::Retired, Mode::Retired], 0);
    harness.pool.request(css("/base", "base")).unwrap();
    harness.pool.request(css("/head", "head")).unwrap();
    let pool = harness.pool.clone();
    let ending = thread::spawn(move || pool.release_idle());
    gate.entered();
    let waited = harness.events.read();
    harness.pool.abort().unwrap();
    let forced = harness.events.read()[waited.len()..].to_vec();
    gate.open();
    ending.join().unwrap().unwrap();
    assert_eq!(
        waited[waited.len() - 3..],
        [Event::Shutdown(0), Event::Shutdown(1), Event::Reap(0)],
        "every shutdown comes before the first wait"
    );
    assert_eq!(forced, [Event::Kill(0), Event::Kill(1)]);
}

#[test]
fn no_process_starts_in_a_slot_before_the_old_process_exits() {
    for end in ENDS {
        let old = match end {
            End::RootSwitch => Mode::Base,
            End::Idle | End::Recycle => Mode::IdleShutdown,
        };
        let gate = Arc::new(Gate::default());
        let exit = gate.clone();
        let order = Arc::new(Mutex::new(Vec::new()));
        let observed = order.clone();
        let harness = Harness::new(
            1,
            &[old, Mode::Foreground],
            Arc::new(move |event| match event {
                Event::Reap(0) => {
                    exit.block();
                    observed.lock().unwrap().push("exit");
                }
                Event::Spawn(1, _) => observed.lock().unwrap().push("start"),
                _ => {}
            }),
        );
        harness.pool.request(css("/base", "base")).unwrap();
        let pool = harness.pool.clone();
        let ending = thread::spawn(move || end.run(&pool));
        gate.entered();
        let earlier = harness.pool.lock().ticket;
        let pool = harness.pool.clone();
        let queued = thread::spawn(move || pool.request(css("/head", "queued")));
        let waits = {
            let state = harness.pool.lock();
            let state = harness
                .pool
                .ready
                .wait_while(state, |state| state.ticket == earlier)
                .unwrap();
            state.waiting.len()
        };
        gate.open();
        ending.join().unwrap().unwrap();
        queued.join().unwrap().unwrap();
        harness.pool.abort().unwrap();
        assert_eq!(waits, 1, "{end:?}: the slot was free before the exit");
        assert_eq!(*order.lock().unwrap(), ["exit", "start"], "{end:?}");
    }
}

#[test]
fn one_grace_period_covers_every_released_process() {
    let harness = Harness::plain(2, &[Mode::IdleShutdown, Mode::IdleShutdown]);
    harness.pool.request(css("/base", "base")).unwrap();
    harness.pool.request(css("/head", "head")).unwrap();
    harness.pool.release_idle().unwrap();
    let deadlines = harness.events.deadlines.lock().unwrap().clone();
    assert_eq!(deadlines.len(), 2);
    assert_eq!(deadlines[0], deadlines[1]);
}

#[test]
fn idle_release_gives_each_slot_back_after_its_own_exit() {
    let (harness, gate) = blocked(
        2,
        &[Mode::IdleShutdown, Mode::IdleShutdown, Mode::Foreground],
        1,
    );
    harness.pool.request(css("/base", "base")).unwrap();
    harness.pool.request(css("/head", "head")).unwrap();
    let pool = harness.pool.clone();
    let ending = thread::spawn(move || pool.release_idle());
    gate.entered();
    harness.pool.request(css("/head", "late")).unwrap();
    gate.open();
    ending.join().unwrap().unwrap();
    let available = harness.pool.lock().available.len();
    harness.pool.abort().unwrap();
    assert_eq!(available, 2);
}

#[test]
fn an_unconfirmed_exit_keeps_the_control_and_takes_only_its_slot_out_of_use() {
    for end in ENDS {
        let failing = match end {
            End::RootSwitch => Mode::Retired,
            End::Idle | End::Recycle => Mode::Unconfirmed,
        };
        let other = match end {
            End::Idle => Mode::Foreground,
            End::Recycle | End::RootSwitch => Mode::IdleShutdown,
        };
        let harness = Harness::fault(2, &[failing, other], Event::Reap(0));
        let pool = &harness.pool;
        pool.request(css("/base", "base")).unwrap();
        if end == End::RootSwitch {
            // The switch takes slot 0 only while no slot is free.
            pool.request(css("/other", "other")).unwrap();
        }
        let outcome = end.run(pool);
        assert_eq!(
            harness.events.read().contains(&Event::Unconfirmed(0)),
            end != End::RootSwitch,
            "{end:?}"
        );
        match end {
            End::Recycle => outcome.unwrap(),
            End::Idle | End::RootSwitch => assert!(
                matches!(outcome, Err(Error::Unavailable { part }) if part == "injected"),
                "{end:?}"
            ),
        }
        {
            let state = pool.lock();
            assert!(state.controls.contains_key(&0), "{end:?}");
            assert!(!state.available.contains(&0), "{end:?}");
            assert!(!state.stopped, "{end:?}");
            assert!(!state.head.return_disabled, "{end:?}");
        }
        pool.request(css("/other", "healthy")).unwrap();
        assert_eq!(
            harness.events.read().last(),
            Some(&Event::Request(1, "healthy".into())),
            "{end:?}"
        );
        if end == End::Idle {
            pool.abort().unwrap();
        } else {
            pool.shutdown().unwrap();
        }
    }
}

#[test]
fn a_recycle_that_loses_the_last_slot_still_returns_its_result() {
    let harness = Harness::fault(1, &[Mode::Unconfirmed], Event::Reap(0));
    harness.pool.request(css("/base", "base")).unwrap();
    End::Recycle.run(&harness.pool).unwrap();
    let late = harness.pool.request(css("/base", "base"));
    harness.pool.shutdown().unwrap();
    assert!(matches!(late, Err(Error::Cancelled)));
}

#[test]
fn a_stop_during_a_recycle_that_loses_the_last_slot_cancels_the_request() {
    let gate = Arc::new(Gate::default());
    let exit = gate.clone();
    let harness = Harness::fault_with_hook(
        1,
        &[Mode::Unconfirmed],
        Event::Reap(0),
        Arc::new(move |event| {
            if event == Event::Reap(0) {
                exit.block();
            }
        }),
    );
    harness.pool.request(css("/base", "base")).unwrap();
    let pool = harness.pool.clone();
    let ending = thread::spawn(move || End::Recycle.run(&pool));
    gate.entered();
    harness.pool.abort().unwrap();
    gate.open();
    let outcome = ending.join().unwrap();
    harness.pool.shutdown().unwrap();
    assert!(matches!(outcome, Err(Error::Cancelled)), "{outcome:?}");
}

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
