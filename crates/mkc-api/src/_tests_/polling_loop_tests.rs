//! The shared polling loop: two passes with the pause between them, no call
//! and no end without a pass, and a pass that panics, with a clock that ends
//! only its first pause.

#![allow(clippy::unwrap_used, clippy::panic)]

use std::future;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_test_support::capture::Trace;
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use tracing::Level;
use tracing::instrument::WithSubscriber;
use unimock::{MockFn, Unimock, matching};

use crate::check_runtime::CheckClockMock;
use crate::github_runtime::WorkerLoop;
use crate::polling_loop::{PollingLoop, WorkerPassMock};

/// The pause of the loops under test.
const PAUSE: Duration = Duration::from_secs(5);
/// The name of the loops under test in their error log.
const NAME: &str = "test worker";
/// The text of the panic of a failing pass.
const PANIC: &str = "the first pass fails";

/// The passes and the pauses of one loop, in their order.
type Events = Arc<Mutex<Vec<String>>>;

/// A clock that records each pause with its length when the loop asks for
/// it. The first pause ends at once when the loop waits on it, and records
/// its end. Each later pause never ends, and it reports that the loop waits
/// on it.
fn clock(events: Events, paused: mpsc::UnboundedSender<()>) -> Unimock {
    let pauses = AtomicUsize::new(0);
    Unimock::new(
        CheckClockMock::sleep
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, pause| {
                let event = format!("pause {}s", pause.as_secs());
                events.lock().unwrap().push(event);
                if pauses.fetch_add(1, Ordering::SeqCst) == 0 {
                    let events = events.clone();
                    return Box::pin(async move {
                        events.lock().unwrap().push("pause ended".to_owned());
                    });
                }
                let paused = paused.clone();
                Box::pin(async move {
                    paused.send(()).unwrap();
                    future::pending().await
                })
            })),
    )
}

/// A pass that records each run. With `first_panics`, the first run panics.
fn pass(events: Events, first_panics: bool) -> Unimock {
    let runs = AtomicUsize::new(0);
    Unimock::new(
        WorkerPassMock::run_once
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let panics = first_panics && runs.fetch_add(1, Ordering::SeqCst) == 0;
                let event = if panics { "panicking pass" } else { "pass" };
                events.lock().unwrap().push(event.to_owned());
                if panics {
                    panic!("{PANIC}");
                }
            })),
    )
}

/// Run a loop of `pass` and `clock` on its own task, which logs to the
/// returned capture.
fn start(pass: Unimock, clock: Unimock) -> (JoinHandle<()>, Trace) {
    let trace = Trace::default();
    let polling = PollingLoop {
        pass: Some(Arc::new(pass)),
        clock: Arc::new(clock),
        pause: PAUSE,
        name: NAME,
    };
    let running = async move { polling.run().await };
    (
        tokio::spawn(running.with_subscriber(trace.dispatcher())),
        trace,
    )
}

/// Wait until the loop waits on its second pause, with a guard against a
/// hung loop.
async fn second_pause(paused: &mut mpsc::UnboundedReceiver<()>) {
    let reached = tokio::time::timeout(Duration::from_secs(10), paused.recv());
    assert_eq!(
        reached.await,
        Ok(Some(())),
        "the loop must wait on its second pause"
    );
}

/// The message of each error of `trace`, with whether its `error` field
/// holds the text of the pass's panic.
fn failures(trace: &Trace) -> Vec<(String, bool)> {
    trace
        .events()
        .into_iter()
        .filter(|event| event.level == Level::ERROR)
        .map(|event| {
            let field = |name: &str| {
                event
                    .fields
                    .iter()
                    .find(|(field, _)| field == name)
                    .map(|(_, value)| value.clone())
                    .unwrap_or_default()
            };
            (field("message"), field("error").contains(PANIC))
        })
        .collect()
}

#[tokio::test]
async fn two_passes_run_with_the_pause_between_them() {
    let events = Events::default();
    let (pauses, mut paused) = mpsc::unbounded_channel();

    let (running, _) = start(pass(events.clone(), false), clock(events.clone(), pauses));
    second_pause(&mut paused).await;
    running.abort();

    assert_eq!(
        *events.lock().unwrap(),
        ["pass", "pause 5s", "pause ended", "pass", "pause 5s"]
    );
}

#[tokio::test(start_paused = true)]
async fn without_a_pass_the_loop_calls_nothing_and_never_ends() {
    let polling = PollingLoop {
        pass: None,
        clock: Arc::new(Unimock::new(())),
        pause: PAUSE,
        name: NAME,
    };

    let ended = tokio::time::timeout(Duration::from_secs(24 * 3600), polling.run()).await;

    assert!(ended.is_err(), "the loop ended within a day");
}

#[tokio::test]
async fn a_pass_that_panics_is_logged_and_the_next_pass_still_runs() {
    let events = Events::default();
    let (pauses, mut paused) = mpsc::unbounded_channel();

    let (running, trace) = start(pass(events.clone(), true), clock(events.clone(), pauses));
    second_pause(&mut paused).await;
    running.abort();

    assert_eq!(
        *events.lock().unwrap(),
        [
            "panicking pass",
            "pause 5s",
            "pause ended",
            "pass",
            "pause 5s"
        ]
    );
    assert_eq!(
        failures(&trace),
        [("test worker task failed".to_owned(), true)]
    );
}
