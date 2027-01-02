//! Entry details encode on the generation's workers and write in path order.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, ThreadId};

use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::types::RenderGenerationMock;
use mokly_graph::workers::{ComparisonTask, RenderWorkers, ThreadWorkers};
use mokly_model::canonical;
use mokly_model::output::validation::INDEX;
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::readers;
use tracing::span::{Attributes, Id, Record};
use tracing::subscriber::Interest;
use tracing::{Dispatch, Event, Metadata, Subscriber};
use unimock::{MockFn, Unimock, matching};

use crate::detail_files::file_path;
use crate::error::{Error, InternalError};
use crate::identity::finalize;
use crate::identity_support::{page_detail, page_index};
use crate::stage_support::{active, writer, writer_without_files};
use crate::transaction::CancellationMock;

const PATHS: [&str; 3] = ["a", "b", "c"];

type Schedule = Arc<dyn Fn(&dyn ComparisonTask, &mut dyn ComparisonConsumer) + Send + Sync>;

fn catalogue() -> (CatalogueReadModel, BTreeMap<String, EntryDetail>) {
    let index = page_index(&PATHS);
    let details = PATHS
        .iter()
        .map(|path| ((*path).to_owned(), page_detail(&index, path)))
        .collect();
    (index, details)
}

/// A generation whose one ordered stream runs the given schedule.
fn generation(schedule: Schedule) -> Unimock {
    Unimock::new(
        RenderGenerationMock::schedule_comparison_stream
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, task, consumer| schedule(task, consumer))),
    )
}

/// Admit every index and count it, encode in reverse order, then write in order.
fn reversed(admitted: Arc<AtomicUsize>) -> Schedule {
    Arc::new(move |task, consumer| {
        let count = (0..).take_while(|index| consumer.admit(*index)).count();
        admitted.store(count, Ordering::SeqCst);
        for index in (0..count).rev() {
            task.run(index);
        }
        for index in 0..count {
            if !consumer.consume(index) {
                break;
            }
        }
    })
}

/// Admit and consume every index, but skip its task, as a cancelled scheduler does.
fn skipped() -> Schedule {
    Arc::new(|_, consumer| {
        let count = (0..).take_while(|index| consumer.admit(*index)).count();
        for index in 0..count {
            if !consumer.consume(index) {
                break;
            }
        }
    })
}

/// Record the thread on which each span starts, for every thread that carries
/// this dispatcher, as the render workers do.
#[derive(Clone, Default)]
struct SpanThreads {
    spans: Arc<Mutex<Vec<(&'static str, ThreadId)>>>,
    next: Arc<AtomicU64>,
}

impl SpanThreads {
    fn threads(&self, name: &str) -> Vec<ThreadId> {
        let spans = self.spans.lock().unwrap();
        spans
            .iter()
            .filter(|(span, _)| *span == name)
            .map(|(_, thread)| *thread)
            .collect()
    }
}

impl Subscriber for SpanThreads {
    fn register_callsite(&self, _: &'static Metadata<'static>) -> Interest {
        Interest::sometimes()
    }

    fn enabled(&self, _: &Metadata<'_>) -> bool {
        true
    }

    fn new_span(&self, span: &Attributes<'_>) -> Id {
        let name = span.metadata().name();
        self.spans
            .lock()
            .unwrap()
            .push((name, thread::current().id()));
        Id::from_u64(self.next.fetch_add(1, Ordering::SeqCst) + 1)
    }

    fn record(&self, _: &Id, _: &Record<'_>) {}

    fn record_follows_from(&self, _: &Id, _: &Id) {}

    fn event(&self, _: &Event<'_>) {}

    fn enter(&self, _: &Id) {}

    fn exit(&self, _: &Id) {}
}

#[test]
fn writes_every_detail_in_path_order_with_its_own_id_when_the_workers_finish_out_of_order() {
    let (mut index, details) = catalogue();
    let admitted = Arc::new(AtomicUsize::new(0));
    let generation = generation(reversed(admitted.clone()));
    let (mut stage, writes) = writer(active());

    finalize(&mut index, &details, &mut stage, &generation, &|_| {}).unwrap();

    assert_eq!(admitted.load(Ordering::SeqCst), PATHS.len());
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    let mut expected: Vec<_> = PATHS.iter().map(|path| file_path(path)).collect();
    expected.push(INDEX.to_owned());
    assert_eq!(order, expected);
    for (file, path) in writes.files.iter().zip(PATHS) {
        let detail = readers::detail(std::str::from_utf8(&file.bytes).unwrap()).unwrap();
        let wire: serde_json::Value = serde_json::from_slice(&file.bytes).unwrap();
        assert_eq!(detail.entries().next().unwrap().path(), path);
        assert_eq!(detail.detail_id(), canonical::detail_id(&wire).unwrap());
        let record = index.pages.iter().find(|page| page.entry.path == path);
        assert_eq!(record.unwrap().detail_id, detail.detail_id(), "{path}");
    }
}

#[test]
fn encodes_each_detail_on_a_render_worker_and_not_on_the_writing_thread() {
    let (mut index, details) = catalogue();
    let workers = Arc::new(ThreadWorkers::new(2).unwrap());
    let generation = generation(Arc::new(move |task, consumer| {
        workers.comparison_stream(task, consumer);
    }));
    let (mut stage, _writes) = writer(active());
    let spans = SpanThreads::default();
    let writing_thread = thread::current().id();

    tracing::dispatcher::with_default(&Dispatch::new(spans.clone()), || {
        finalize(&mut index, &details, &mut stage, &generation, &|_| {}).unwrap();
    });

    let encodings = spans.threads("detail.build");
    assert_eq!(encodings.len(), PATHS.len(), "{encodings:?}");
    let on_writer = encodings
        .iter()
        .filter(|thread| **thread == writing_thread)
        .count();
    assert_eq!(on_writer, 0, "{encodings:?}");
}

#[test]
fn the_first_failed_detail_write_stops_every_later_write() {
    let (mut index, details) = catalogue();
    let generation = generation(reversed(Arc::new(AtomicUsize::new(0))));
    let (mut stage, writes) = writer(active());
    stage.write(&file_path("b"), b"taken").unwrap();

    let error = finalize(&mut index, &details, &mut stage, &generation, &|_| {}).unwrap_err();

    assert!(
        matches!(&error, Error::Collision { path, .. } if path == &file_path("b")),
        "{error:?}"
    );
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    assert_eq!(order, [file_path("b"), file_path("a")]);
}

#[test]
fn a_detail_that_a_cancelled_command_skips_returns_cancelled() {
    let (mut index, details) = catalogue();
    let generation = generation(skipped());
    let cancelled = Unimock::new(
        CancellationMock::requested
            .each_call(matching!())
            .returns(true),
    );
    let mut stage = writer_without_files(cancelled);

    let error = finalize(&mut index, &details, &mut stage, &generation, &|_| {}).unwrap_err();

    assert!(matches!(error, Error::Cancelled), "{error:?}");
    let ids: Vec<_> = details
        .values()
        .map(|detail| detail.detail_id.as_str())
        .collect();
    assert_eq!(ids, ["", "", ""]);
}

#[test]
fn a_detail_that_an_active_command_skips_is_incomplete() {
    let (mut index, details) = catalogue();
    let generation = generation(skipped());
    let mut stage = writer_without_files(active());

    let error = finalize(&mut index, &details, &mut stage, &generation, &|_| {}).unwrap_err();

    assert!(
        matches!(&error, Error::Internal(InternalError::IncompleteDetails)),
        "{error:?}"
    );
}

#[test]
fn a_stream_that_ends_early_fails_instead_of_writing_the_index() {
    let (mut index, details) = catalogue();
    let generation = generation(Arc::new(|task, consumer| {
        assert!(consumer.admit(0));
        task.run(0);
        assert!(consumer.consume(0));
    }));
    let (mut stage, writes) = writer(active());

    let error = finalize(&mut index, &details, &mut stage, &generation, &|_| {}).unwrap_err();

    assert!(
        matches!(&error, Error::Internal(InternalError::IncompleteDetails)),
        "{error:?}"
    );
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    assert_eq!(order, [file_path("a")]);
}
