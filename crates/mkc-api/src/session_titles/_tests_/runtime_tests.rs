//! The title loop: a run at once after a wake, a run at once while sessions wait, and a
//! 30-second poll, with a clock that never ends its sleep.

use std::future::{self, Future};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use tokio::sync::{Notify, mpsc};
use unimock::{MockFn, Unimock, matching};

use crate::check_runtime::CheckClockMock;
use crate::error::{ApiError, Result};
use crate::github_runtime::WorkerLoop;
use crate::session_titles::runtime::TitleWorkerLoop;
use crate::session_titles::worker::TitleWorkerMock;
use crate::worker_intervals::WorkerIntervals;

type Events = Arc<Mutex<Vec<String>>>;

/// A clock that records each poll with its interval, and whose sleep never ends.
fn clock(events: Events, polls: mpsc::UnboundedSender<()>) -> Unimock {
    Unimock::new(
        CheckClockMock::sleep
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, interval| {
                events
                    .lock()
                    .unwrap()
                    .push(format!("poll {}s", interval.as_secs()));
                polls.send(()).unwrap();
                Box::pin(future::pending())
            })),
    )
}

/// A worker that records each run and gives the run's result.
fn worker(events: Events, result: fn(usize) -> Result<bool>) -> Unimock {
    let runs = AtomicUsize::new(0);
    Unimock::new(
        TitleWorkerMock::run_once
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                events.lock().unwrap().push("run".to_owned());
                result(runs.fetch_add(1, Ordering::SeqCst))
            })),
    )
}

/// Wait for the loop's next poll, with a guard against a hung loop.
async fn next_poll(polled: &mut mpsc::UnboundedReceiver<()>) {
    let poll = tokio::time::timeout(Duration::from_secs(10), polled.recv());
    assert_eq!(
        poll.await,
        Ok(Some(())),
        "the loop must reach its next wait"
    );
}

fn start(worker: Unimock, wake: Arc<Notify>, clock: Unimock) -> impl Future<Output = ()> {
    let title_loop = TitleWorkerLoop {
        worker: Arc::new(worker),
        wake,
        clock: Arc::new(clock),
        interval: WorkerIntervals::default().session_titles,
    };
    async move { title_loop.run().await }
}

#[tokio::test]
async fn a_wake_from_a_start_ends_the_poll_at_once() {
    let events = Events::default();
    let (polls, mut polled) = mpsc::unbounded_channel();
    let wake = Arc::new(Notify::new());
    let running = tokio::spawn(start(
        worker(events.clone(), |_| Ok(false)),
        wake.clone(),
        clock(events.clone(), polls),
    ));
    next_poll(&mut polled).await;
    events.lock().unwrap().push("wake".to_owned());
    wake.notify_one();
    next_poll(&mut polled).await;
    running.abort();
    assert_eq!(
        *events.lock().unwrap(),
        ["run", "poll 30s", "wake", "run", "poll 30s"]
    );
}

#[tokio::test]
async fn the_loop_runs_again_at_once_while_sessions_wait_and_polls_after_a_failure() {
    let events = Events::default();
    let (polls, mut polled) = mpsc::unbounded_channel();
    let running = tokio::spawn(start(
        worker(events.clone(), |run| match run {
            0 | 1 => Ok(true),
            _ => Err(ApiError::internal_message("the store failed")),
        }),
        Arc::new(Notify::new()),
        clock(events.clone(), polls),
    ));
    next_poll(&mut polled).await;
    running.abort();
    assert_eq!(*events.lock().unwrap(), ["run", "run", "run", "poll 30s"]);
}
