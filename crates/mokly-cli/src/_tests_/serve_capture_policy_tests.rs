//! Serve's base comparison shares the capture threads with early renders.

use std::sync::{Arc, Mutex};
use std::thread;

use mokly_graph::capture_window::CaptureConsumerMock;
use mokly_graph::workers::{ComparisonTaskMock, ThreadWorkers};
use unimock::{MockFn, Unimock, matching};

use crate::serve_pool::PoolSchedulingMock;

#[test]
fn serve_base_early_renders_share_the_capture_pool() {
    let workers = super::workers(
        Arc::new(ThreadWorkers::new(1).unwrap()),
        Arc::new(Unimock::new(
            PoolSchedulingMock::limit
                .each_call(matching!())
                .returns(1_usize),
        )),
    )
    .unwrap();
    let ids = Arc::new(Mutex::new(Vec::new()));
    let observed = ids.clone();
    let task = Unimock::new(
        ComparisonTaskMock::run
            .each_call(matching!(0))
            .answers_arc(Arc::new(move |_, _| {
                observed.lock().unwrap().push(thread::current().id());
            }))
            .n_times(2),
    );
    let mut consumer = Unimock::new((
        CaptureConsumerMock::admit
            .each_call(matching!(_))
            .answers(&|_, index| index == 0),
        CaptureConsumerMock::complete
            .some_call(matching!(0))
            .returns(true),
    ));
    workers.capture_window(1, &task, &mut consumer);
    workers.prefetch_tasks(1, &task);
    let ids = ids.lock().unwrap();
    assert_eq!(
        ids[0], ids[1],
        "Serve base early renders must share the capture thread"
    );
}
