//! A stopped pool keeps the control of a process tree that did not end, for each later stop.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::pool::{Pool, SidecarPool};
use crate::pool_options::{Launch, PoolOptions};
use crate::pool_retirement::Signal;
use crate::pool_state::Slot;
use crate::workers::{ControlMock, Spawned};

/// A pool whose clock fails each test that waits for busy work.
fn pool(stopped: bool, control: &Unimock) -> Pool {
    let pool = Pool::new(
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        Launch {
            capture_durability: false,
            node: "node".into(),
            entry: "sidecar.js".into(),
            repository: "/repo".into(),
            version: "test".into(),
        },
        PoolOptions {
            size: 1.try_into().unwrap(),
            timeout_ms: None,
        },
    );
    {
        let mut state = pool.lock();
        state.stopped = stopped;
        state.slots.push(None);
        state.controls.insert(0, Arc::new(control.clone()));
    }
    pool
}

fn end(pool: &Pool, control: &Unimock) {
    let process = Spawned {
        worker: Box::new(Unimock::new(())),
        control: Arc::new(control.clone()),
    };
    assert!(
        pool.confirm_exit(0, process, Signal::Kill, Ok(()), 100)
            .is_ok()
    );
    let state = pool.lock();
    assert!(state.controls.is_empty());
    assert!(state.retired.is_empty());
}

#[test]
fn a_later_stop_reaches_a_confirmed_exit_whose_last_kill_failed() {
    let control = Unimock::new((
        ControlMock::finish
            .next_call(matching!(100))
            .returns(Ok(())),
        ControlMock::tree_ended
            .next_call(matching!())
            .returns(false),
        ControlMock::kill.next_call(matching!()).returns(Ok(())),
    ));
    let pool = pool(true, &control);
    end(&pool, &control);
    pool.abort().unwrap();
}

#[test]
fn a_confirmed_exit_lets_go_of_the_control_when_no_stop_needs_it() {
    for (stopped, ended) in [(true, true), (false, false)] {
        let control = Unimock::new((
            ControlMock::finish
                .next_call(matching!(100))
                .returns(Ok(())),
            ControlMock::tree_ended
                .each_call(matching!())
                .returns(ended),
        ));
        let pool = pool(stopped, &control);
        end(&pool, &control);
        pool.abort().unwrap();
    }
}

#[test]
fn a_returned_process_of_a_stopped_pool_is_not_busy_and_a_later_stop_reaches_it() {
    let control = Unimock::new(ControlMock::kill.next_call(matching!()).returns(Ok(())));
    let pool = pool(true, &control);
    pool.release(
        0,
        Some(Slot {
            source_root: "/repo".into(),
            worker: Box::new(Unimock::new(())),
            control: Arc::new(control.clone()),
            generations: BTreeMap::new(),
            maps: BTreeSet::new(),
            described: BTreeSet::new(),
            bindings: BTreeMap::new(),
            contexts: BTreeSet::new(),
            renders: 0,
            requests: 0,
            last_compilation: None,
        }),
        None,
    );
    // The kill of the mock comes once, so a kill here fails the later stop.
    pool.cancel_requests().unwrap();
    pool.abort().unwrap();
}
