//! Queued view reads stop when the command is cancelled or a write fails.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_model::namespace;
use unimock::{MockFn, Unimock, matching};

use super::assembly_views_support::{ROUTES, Schedule, generation, reversed, windowed};
use crate::assembly_views::write;
use crate::error::Error;
use crate::stage_support::{active, writer, writer_without_files};
use crate::transaction::Cancellation;

#[test]
fn a_cancelled_command_renders_and_writes_no_document() {
    let graph = generation(&[], &[], Arc::new(reversed));
    let cancelled = Unimock::new(
        crate::transaction::CancellationMock::requested
            .each_call(matching!())
            .returns(true),
    );
    let mut stage = writer_without_files(cancelled);
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(matches!(error, Error::Cancelled), "{error:?}");
}

struct Signal(Arc<AtomicBool>);

impl Cancellation for Signal {
    fn requested(&self) -> bool {
        self.0.load(Ordering::Acquire)
    }
}

#[test]
fn an_interrupt_after_admission_stops_reads_that_have_not_started() {
    let interrupted = Arc::new(AtomicBool::new(false));
    let signal = Arc::clone(&interrupted);
    let schedule: Schedule = Arc::new(move |task, consumer| {
        let admitted = (0..).take_while(|index| consumer.admit(*index)).count();
        signal.store(true, Ordering::Release);
        for index in 0..admitted {
            task.run(index);
        }
        for index in 0..admitted {
            if !consumer.consume(index) {
                break;
            }
        }
    });
    let graph = generation(&[], &[], schedule);
    let mut stage = writer_without_files(Signal(interrupted));
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(matches!(error, Error::Cancelled), "{error:?}");
}

#[test]
fn a_failed_write_stops_reads_that_have_not_started() {
    // Route b fails its render before route a reaches its write, and route a
    // then collides with a file that the stage already holds. Routes c and d
    // must not render after the failed write.
    let graph = generation(&ROUTES[..2], &["b/index.html"], Arc::new(windowed));
    let (mut stage, _writes) = writer(active());
    let first = namespace::generated(ROUTES[0]);
    stage.write(&first, b"earlier").unwrap();
    let error = write(&graph, &mut BTreeMap::new(), &mut stage).unwrap_err();
    assert!(
        matches!(&error, Error::Collision { path, other } if path == &first && other == &first),
        "{error:?}"
    );
}
