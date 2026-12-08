//! The view pass has its own workers and admission bound.

use std::collections::BTreeSet;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::capture_window::CaptureConsumerMock;
use crate::comparison_stream::ComparisonConsumerMock;
use crate::workers::{ComparisonTask, ComparisonTaskMock, RenderWorkers, ThreadWorkers};

use super::{ViewPass, ViewPassReads, ViewValidation};

const VIEWS: usize = 24;

fn admit(index: usize, admitted: &AtomicUsize) -> bool {
    if index >= VIEWS {
        return false;
    }
    admitted.fetch_add(1, Ordering::Relaxed);
    true
}

fn comparison_consumer(admitted: Arc<AtomicUsize>) -> Unimock {
    Unimock::new((
        ComparisonConsumerMock::admit
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, index| admit(index, &admitted))),
        ComparisonConsumerMock::consume
            .next_call(matching!(0))
            .returns(false),
    ))
}

#[derive(Default)]
struct ReadWorkers(Mutex<Vec<(usize, usize)>>);

impl ViewPassReads for ReadWorkers {
    fn run(&self, index: usize, task: &dyn ComparisonTask) {
        self.0
            .lock()
            .unwrap()
            .push((index, rayon::current_num_threads()));
        task.run(index);
    }
}

#[test]
fn view_pass_slots_use_twice_the_workers_and_four_slots_per_pass_thread() {
    let workers = ThreadWorkers::new(2).unwrap();
    let reads = Arc::new(ReadWorkers::default());
    let validation = Arc::new(ViewValidation::new(Arc::new(AtomicBool::new(false))));
    let pass = ViewPass::new(validation, Some(reads.clone()), &workers).unwrap();
    let admitted = Arc::new(AtomicUsize::new(0));
    let mut consumer = comparison_consumer(admitted.clone());
    let task = Unimock::new(ComparisonTaskMock::run.each_call(matching!(_)).returns(()));

    pass.schedule(&workers, &task, &mut consumer);

    let mut reads = reads.0.lock().unwrap();
    let widths: BTreeSet<_> = reads.iter().map(|(_, width)| *width).collect();
    assert_eq!(
        (widths, admitted.load(Ordering::Relaxed)),
        (BTreeSet::from([4]), 16)
    );
    reads.sort_unstable();
    assert_eq!(*reads, (0..16).map(|index| (index, 4)).collect::<Vec<_>>());
}

#[test]
fn ordinary_comparison_and_capture_keep_their_worker_windows() {
    let workers = ThreadWorkers::new(2).unwrap();
    let widths = Arc::new(Mutex::new(Vec::new()));
    let observed = widths.clone();
    let task = Unimock::new(
        ComparisonTaskMock::run
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                observed.lock().unwrap().push(rayon::current_num_threads());
            })),
    );
    let admitted = Arc::new(AtomicUsize::new(0));
    workers.comparison_stream(&task, &mut comparison_consumer(admitted.clone()));
    assert_eq!(admitted.load(Ordering::Relaxed), 4);

    let admitted = Arc::new(AtomicUsize::new(0));
    let first = Arc::new(Mutex::new(None));
    let arrivals = admitted.clone();
    let first_completion = first.clone();
    let mut capture = Unimock::new((
        CaptureConsumerMock::admit
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, index| admit(index, &admitted))),
        CaptureConsumerMock::complete
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                first_completion
                    .lock()
                    .unwrap()
                    .get_or_insert_with(|| arrivals.load(Ordering::Relaxed));
                true
            })),
    ));
    workers.capture_window(workers.capture_parallelism(), &task, &mut capture);
    assert_eq!(*first.lock().unwrap(), Some(2));
    assert_eq!(*widths.lock().unwrap(), vec![2; 4 + VIEWS]);
}
