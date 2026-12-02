//! The real publication adapter drains queued documents before releasing their holds.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;

use mokly_cli::cancellation::BuildCancellation;
use mokly_cli::grammar::Common;
use mokly_cli::output::{Mode, Style};
use mokly_cli::publication::build::StaticOutput;
use mokly_cli::redaction::Redactor;
use mokly_compare::render_identity::NativeIdentityMock;
use mokly_compare::render_pending::StoreObserverMock;
use mokly_compare::render_store::{DocumentBackendMock, WriteOutcome};
use mokly_compare::render_writer::{DocumentWriter, WriterLimits};
use mokly_compare::render_writer_control::Startup;
use mokly_graph::cache::{Artifact, MemoryCache, RenderCache};
use mokly_graph::document_store::{DocumentStore, OfferOutcome, StoreKey};
use mokly_graph::key::NodeKey;
use mokly_html::composition::Composed;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::one_shot::{Lines, command_output};

use super::{CommandDocuments, Output};

#[derive(Debug, PartialEq, Eq)]
enum Completion {
    Started,
    Returned,
}

#[test]
fn confirmed_publication_drains_queued_documents_before_releasing_leases() {
    let first = NodeKey("first".into());
    let last = NodeKey("last".into());
    let artifact = Arc::new(Artifact {
        bytes: b"document".to_vec(),
        content_type: "text/html".into(),
        fragment: None,
        document: Some(Composed {
            tree: vec![],
            usage: CatalogueUsage::Unavailable,
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
    });
    let cache = Arc::new(MemoryCache::new(256 * 1024 * 1024, 128 * 1024 * 1024));
    for key in [&first, &last] {
        cache.insert(key.clone(), artifact.clone());
    }
    let (saving, started) = mpsc::channel();
    let (release, released) = mpsc::channel();
    let pause = Mutex::new(Some(released));
    let releases = Arc::new(AtomicUsize::new(0));
    let release_calls = releases.clone();
    let backend = Arc::new(Unimock::new((
        DocumentBackendMock::version
            .each_call(matching!())
            .returns("current"),
        DocumentBackendMock::save
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, batch| {
                if let Some(released) = pause.lock().unwrap().take() {
                    saving.send(()).unwrap();
                    let _ = released.recv();
                }
                WriteOutcome::Written(batch.documents())
            })),
        DocumentBackendMock::finish
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                release_calls.fetch_add(1, Ordering::Relaxed);
                Ok(())
            }))
            .at_least_times(0),
    )));
    let completing = Arc::new(AtomicBool::new(false));
    let signal = completing.clone();
    let (events, observed) = mpsc::channel();
    let states = events.clone();
    let observer = Arc::new(Unimock::new(
        StoreObserverMock::state
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                if signal.swap(false, Ordering::SeqCst) {
                    states.send(Completion::Started).unwrap();
                }
            })),
    ));
    let writer = Arc::new(DocumentWriter::one_shot(
        backend,
        cache.clone(),
        WriterLimits::default(),
        observer,
        Startup {
            identity: Arc::new(Unimock::new(
                NativeIdentityMock::current
                    .each_call(matching!())
                    .returns(Some([7; 32])),
            )),
            context: "publish".into(),
        },
    ));
    let documents = Arc::new(CommandDocuments::default());
    documents.get_or_init(|| writer.clone());
    let style = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    };
    let redactor = Arc::new(Redactor::default());
    let (progress, terminal) = command_output(&style, true, Arc::new(Unimock::new(())));
    let output = Output {
        phases: Arc::new(Lines::new(
            style.clone(),
            redactor.clone(),
            terminal,
            "/repo".into(),
            progress,
        )),
        style,
        redactor,
        common: Common::default(),
        cancellation: Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        pool: Arc::default(),
        cache,
        documents,
    };
    let resume_save = release;
    assert_eq!(
        writer.offer(StoreKey::new(&first, "publish"), first),
        OfferOutcome::Queued
    );
    started.recv().unwrap();
    assert_eq!(
        writer.offer(StoreKey::new(&last, "publish"), last),
        OfferOutcome::Queued
    );
    assert_eq!(writer.stats().queued, 1);
    completing.store(true, Ordering::SeqCst);
    thread::scope(|scope| {
        scope.spawn(|| {
            output.complete();
            events.send(Completion::Returned).unwrap();
        });
        let first_event = observed.recv().unwrap();
        resume_save.send(()).unwrap();
        assert_eq!(first_event, Completion::Started);
    });
    let stats = writer.stats();
    assert_eq!(
        (stats.queued, stats.active, stats.writes, stats.drops),
        (0, 0, 2, 0)
    );
    assert_eq!(
        releases.load(Ordering::Relaxed),
        0,
        "completion must retain the leases"
    );
    output.documents.release();
    drop(output);
    drop(writer);
    assert_eq!(
        releases.load(Ordering::Relaxed),
        1,
        "release must finish the store once"
    );
}
