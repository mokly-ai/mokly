//! Entry details encode on the generation's workers and write in path order.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use mokly_graph::comparison_stream::ComparisonConsumer;
use mokly_graph::types::RenderGenerationMock;
use mokly_graph::workers::ComparisonTask;
use mokly_model::canonical;
use mokly_model::output::validation::INDEX;
use mokly_model::public_detail::EntryDetailV4;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::readers;
use unimock::{MockFn, Unimock, matching};

use crate::detail_files::file_path;
use crate::error::{Error, InternalError};
use crate::identity::finalize;
use crate::identity_support::{page_detail, page_index};
use crate::stage_support::{active, writer, writer_without_files};
use crate::transaction::CancellationMock;

const PATHS: [&str; 3] = ["a", "b", "c"];

type Schedule = Arc<dyn Fn(&dyn ComparisonTask, &mut dyn ComparisonConsumer) + Send + Sync>;

fn catalogue() -> (CatalogueReadModel, BTreeMap<String, EntryDetailV4>) {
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

#[test]
fn encodes_every_detail_on_the_workers_and_writes_the_files_in_path_order() {
    let (mut index, mut details) = catalogue();
    let admitted = Arc::new(AtomicUsize::new(0));
    let generation = generation(reversed(admitted.clone()));
    let (mut stage, writes) = writer(active());

    finalize(&mut index, &mut details, &mut stage, &generation).unwrap();

    assert_eq!(admitted.load(Ordering::SeqCst), PATHS.len());
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    let mut expected: Vec<_> = PATHS.iter().map(|path| file_path(path)).collect();
    expected.push(INDEX.to_owned());
    assert_eq!(order, expected);
    for (file, path) in writes.files.iter().zip(PATHS) {
        let detail = readers::detail(std::str::from_utf8(&file.bytes).unwrap()).unwrap();
        assert_eq!(detail.entry.path, path);
        assert_eq!(detail.detail_id, canonical::detail_id(&detail).unwrap());
        assert_eq!(details[path].detail_id, detail.detail_id, "{path}");
        let record = index.pages.iter().find(|page| page.entry.path == path);
        assert_eq!(record.unwrap().entry.detail_id, detail.detail_id, "{path}");
    }
}

#[test]
fn the_first_failed_detail_write_stops_every_later_write() {
    let (mut index, mut details) = catalogue();
    let generation = generation(reversed(Arc::new(AtomicUsize::new(0))));
    let (mut stage, writes) = writer(active());
    stage.write(&file_path("b"), b"taken").unwrap();

    let error = finalize(&mut index, &mut details, &mut stage, &generation).unwrap_err();

    assert!(
        matches!(&error, Error::Collision { path, .. } if path == &file_path("b")),
        "{error:?}"
    );
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    assert_eq!(order, [file_path("b"), file_path("a")]);
}

#[test]
fn a_cancelled_command_encodes_no_detail_and_returns_cancelled() {
    let (mut index, mut details) = catalogue();
    let generation = generation(reversed(Arc::new(AtomicUsize::new(0))));
    let cancelled = Unimock::new(
        CancellationMock::requested
            .each_call(matching!())
            .returns(true),
    );
    let mut stage = writer_without_files(cancelled);

    let error = finalize(&mut index, &mut details, &mut stage, &generation).unwrap_err();

    assert!(matches!(error, Error::Cancelled), "{error:?}");
    let ids: Vec<_> = details
        .values()
        .map(|detail| detail.detail_id.as_str())
        .collect();
    assert_eq!(ids, ["", "", ""]);
}

#[test]
fn a_stream_that_ends_early_fails_instead_of_writing_the_index() {
    let (mut index, mut details) = catalogue();
    let generation = generation(Arc::new(|task, consumer| {
        assert!(consumer.admit(0));
        task.run(0);
        assert!(consumer.consume(0));
    }));
    let (mut stage, writes) = writer(active());

    let error = finalize(&mut index, &mut details, &mut stage, &generation).unwrap_err();

    assert!(
        matches!(&error, Error::Internal(InternalError::IncompleteDetails)),
        "{error:?}"
    );
    let writes = writes.lock().unwrap();
    let order: Vec<_> = writes.files.iter().map(|file| file.path.clone()).collect();
    assert_eq!(order, [file_path("a")]);
}
