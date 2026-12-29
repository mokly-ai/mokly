//! `build` exits right after the forced stop of a second interrupt. So these tests hold the
//! first stop, which waits for another sidecar, until they looked for remaining processes.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::sync_channel;
use std::sync::{Arc, Barrier, Mutex};
use std::thread;

use mokly_sidecar::error::{Error, Result};
use mokly_sidecar::pool::{Pool, SidecarPool};
use mokly_sidecar::wire::MethodResult;

use crate::last_kill::scene::{Scene, Step, expect, request};

const ENDING: &str = "ending";
const STOPPING: &str = "stopping";

#[derive(Clone, Copy, Debug)]
enum End {
    Recycle,
    RootSwitch,
    Crash,
}

impl End {
    fn run(self, pool: &Pool) -> Result<MethodResult> {
        match self {
            Self::Recycle => request(pool, "src", ""),
            Self::RootSwitch => request(pool, "tests", ""),
            Self::Crash => request(pool, "src", "crash"),
        }
    }
}

/// Run `work` beside a sidecar that ignores its shutdown, stop the pool at `begin`, and return
/// the outcome of the work and the processes that a second interrupt after it leaves.
fn interrupt(
    recycle: bool,
    begin: Step,
    work: impl FnOnce(&Pool) -> Result<MethodResult> + Send + 'static,
) -> (Result<MethodResult>, Vec<u32>) {
    let scene = Scene::new(2);
    request(&scene.pool, "", "stay").unwrap();
    request(&scene.pool, "src", "").unwrap();
    // The request leaves the other sidecar first in the queue for a root switch.
    request(&scene.pool, "", "").unwrap();
    if recycle {
        scene.exceed_memory();
    }
    let held = Arc::new(Barrier::new(2));
    let release = held.clone();
    let (stops, stopping) = sync_channel(1);
    let waiting = Mutex::new(stopping);
    let [held_once, begun_once] = [false, false].map(AtomicBool::new);
    let (begins, beginning) = sync_channel(1);
    let hook = move |step| match thread::current().name() {
        Some(STOPPING) if step == Step::Exit && !held_once.swap(true, Ordering::SeqCst) => {
            stops.send(()).unwrap();
            release.wait();
        }
        Some(ENDING) if step == begin && !begun_once.swap(true, Ordering::SeqCst) => {
            begins.send(()).unwrap();
            expect(&waiting.lock().unwrap(), "the wait of the first stop");
        }
        _ => {}
    };
    assert!(scene.hook.set(Arc::new(hook)).is_ok());
    let pool = scene.pool.clone();
    let ending = thread::Builder::new()
        .name(ENDING.into())
        .spawn(move || work(&pool))
        .unwrap();
    expect(&beginning, "the step of the ending sidecar");
    let pool = scene.pool.clone();
    let stop = thread::Builder::new()
        .name(STOPPING.into())
        .spawn(move || pool.shutdown())
        .unwrap();
    let outcome = ending.join().unwrap();
    let pool = scene.pool.clone();
    let (forces, forced) = sync_channel(1);
    let force = thread::spawn(move || {
        let outcome = pool.abort();
        forces.send(()).unwrap();
        outcome
    });
    expect(&forced, "the end of the forced stop");
    force.join().unwrap().unwrap();
    let left = scene.survivors();
    if !left.is_empty() {
        scene.clean_up();
    }
    held.wait();
    stop.join().unwrap().unwrap();
    (outcome, left)
}

#[test]
fn a_second_interrupt_leaves_no_process_when_a_stop_meets_an_ending_sidecar() {
    for (end, steps) in [
        (
            End::Recycle,
            &[Step::Exit, Step::Drain, Step::Kill, Step::Killed][..],
        ),
        (
            End::RootSwitch,
            &[Step::Kill, Step::Killed, Step::Exit, Step::Drain],
        ),
        (End::Crash, &[Step::Kill, Step::Killed]),
    ] {
        for step in steps {
            let recycle = matches!(end, End::Recycle);
            let (outcome, left) = interrupt(recycle, *step, move |pool| end.run(pool));
            assert!(
                matches!(outcome, Err(Error::Cancelled)),
                "{end:?} {step:?}: {outcome:?}"
            );
            assert_eq!(left, Vec::<u32>::new(), "{end:?} {step:?}");
        }
    }
}

#[test]
fn a_second_interrupt_leaves_no_process_when_a_request_fails_during_the_stop() {
    let (outcome, left) = interrupt(false, Step::Reply, |pool| {
        request(pool, "src", "refuse-at-shutdown")
    });
    assert!(matches!(outcome, Err(Error::Cancelled)), "{outcome:?}");
    assert_eq!(left, Vec::<u32>::new());
}
