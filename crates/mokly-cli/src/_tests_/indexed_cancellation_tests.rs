//! A cancelled command starts no queued indexed job, except in the capture window.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

use mokly_graph::capture_window::CaptureConsumerMock;
use mokly_graph::comparison_stream::ComparisonConsumerMock;
use mokly_graph::workers::{ComparisonTask, ComparisonTaskMock, RenderWorkers, ThreadWorkers};
use unimock::{MockFn, Unimock, matching};

use crate::cancellation::Cancellation;
use crate::cancelled_work::CancellableWorkers;

const COUNT: usize = 8;

#[derive(Default)]
struct Signal(AtomicBool);

impl Cancellation for Signal {
    fn requested(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
    fn interrupt(&self) -> bool {
        self.0.store(true, Ordering::SeqCst);
        false
    }
}

/// Count the jobs that start when the first one cancels the command. One worker runs
/// them, so no other job runs beside the first one.
fn started(schedule: impl FnOnce(&CancellableWorkers, &dyn ComparisonTask)) -> usize {
    let cancellation = Arc::new(Signal::default());
    let workers = CancellableWorkers {
        inner: Arc::new(ThreadWorkers::new(1).unwrap()),
        cancellation: cancellation.clone(),
    };
    let count = Arc::new(AtomicUsize::new(0));
    let seen = Arc::clone(&count);
    let task = Unimock::new(
        ComparisonTaskMock::run
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                seen.fetch_add(1, Ordering::SeqCst);
                cancellation.interrupt();
            })),
    );
    schedule(&workers, &task);
    count.load(Ordering::SeqCst)
}

#[test]
fn a_cancelled_stream_skips_queued_jobs_and_still_consumes_their_indexes() {
    let consumed = Arc::new(AtomicUsize::new(0));
    let indexes = Arc::clone(&consumed);
    let started = started(|workers, task| {
        let mut consumer = Unimock::new((
            ComparisonConsumerMock::admit
                .each_call(matching!(_))
                .answers(&|_, index| index < COUNT),
            ComparisonConsumerMock::consume
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| {
                    indexes.fetch_add(1, Ordering::SeqCst);
                    true
                })),
        ));
        workers.comparison_stream(task, &mut consumer);
    });
    assert_eq!(started, 1);
    assert_eq!(consumed.load(Ordering::SeqCst), COUNT);
}

#[test]
fn cancelled_indexed_tasks_skip_queued_jobs() {
    assert_eq!(
        started(|workers, task| workers.comparison_tasks(COUNT, task)),
        1
    );
}

#[test]
fn cancelled_prefetch_tasks_skip_queued_jobs() {
    assert_eq!(
        started(|workers, task| workers.prefetch_tasks(COUNT, task)),
        1
    );
}

#[test]
fn a_cancelled_capture_window_still_runs_every_job() {
    let started = started(|workers, task| {
        let mut consumer = Unimock::new((
            CaptureConsumerMock::admit
                .each_call(matching!(_))
                .answers(&|_, index| index < COUNT),
            CaptureConsumerMock::complete
                .each_call(matching!(_))
                .returns(true),
        ));
        workers.capture_window(1, task, &mut consumer);
    });
    assert_eq!(started, COUNT);
}
