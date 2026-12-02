//! A command's result controls the pending keys while the current write finishes.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;

use mokly_graph::cache::{Artifact, MemoryCache, RenderCache};
use mokly_graph::document_store::{DocumentStore, OfferOutcome, StoreKey};
use mokly_graph::key::NodeKey;
use mokly_html::composition::Composed;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::render_identity::NativeIdentityMock;
use crate::render_pending::{StoreObserverMock, StoreWarning};
use crate::render_store::DocumentBackendMock;
use crate::render_store::WriteOutcome;
use crate::render_writer_control::{Preparation, Startup};

use super::{DocumentWriter, WriterLimits};

fn startup() -> Startup {
    Startup {
        identity: Arc::new(Unimock::new(
            NativeIdentityMock::current
                .each_call(matching!())
                .returns(Some([7; 32])),
        )),
        context: "build".into(),
    }
}

#[test]
fn one_shot_constructor_accepts_an_immediate_offer() {
    let writer = DocumentWriter::one_shot(
        Arc::new(Unimock::new(())),
        Arc::new(MemoryCache::new(0, 0)),
        WriterLimits::default(),
        Arc::new(Unimock::new(
            StoreObserverMock::state.each_call(matching!(_)).returns(()),
        )),
        startup(),
    );
    let key = NodeKey("first".into());
    let offered = writer.offer(StoreKey::new(&key, "build"), key);
    writer.shutdown();
    assert_eq!(offered, OfferOutcome::Queued);
}

fn end_command(success: bool, first_save_unavailable: bool) -> (usize, usize, usize) {
    let cache = Arc::new(MemoryCache::new(256 * 1024 * 1024, 128 * 1024 * 1024));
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
    let first = NodeKey("first".into());
    let last = NodeKey("last".into());
    for key in [&first, &last] {
        cache.insert(key.clone(), artifact.clone());
    }
    let (saving, started) = mpsc::channel();
    let (release, released) = mpsc::channel();
    let pause = Mutex::new(Some(released));
    let saves = Arc::new(AtomicUsize::new(0));
    let save_calls = saves.clone();
    let backend = Arc::new(Unimock::new((
        DocumentBackendMock::version
            .each_call(matching!())
            .returns("current"),
        DocumentBackendMock::save
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, batch| {
                save_calls.fetch_add(1, Ordering::Relaxed);
                if let Some(released) = pause.lock().unwrap().take() {
                    saving.send(()).unwrap();
                    let _ = released.recv();
                    if first_save_unavailable {
                        return WriteOutcome::Unavailable;
                    }
                }
                WriteOutcome::Written(batch.documents())
            })),
        DocumentBackendMock::finish
            .next_call(matching!())
            .returns(Ok(())),
    )));
    let (idle, waiting) = mpsc::channel();
    let ending = Arc::new(AtomicBool::new(false));
    let signal = ending.clone();
    let (sealed, stopped) = mpsc::channel();
    let states = StoreObserverMock::state
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, _| {
            if signal.swap(false, Ordering::SeqCst) {
                sealed.send(()).unwrap();
            }
        }));
    let observer = Arc::new(if first_save_unavailable {
        Unimock::new((
            states,
            StoreObserverMock::warning
                .some_call(matching!(StoreWarning::Directory))
                .returns(())
                .once(),
        ))
    } else {
        Unimock::new(states)
    });
    let writer = DocumentWriter::start(
        backend,
        cache,
        WriterLimits::default(),
        observer,
        Some(Preparation::OneShot(startup())),
        Some(idle),
    );
    waiting.recv().unwrap();
    assert_eq!(
        writer.offer(StoreKey::new(&first, "build"), first),
        OfferOutcome::Queued
    );
    started.recv().unwrap();
    assert_eq!(
        writer.offer(StoreKey::new(&last, "build"), last),
        OfferOutcome::Queued
    );
    ending.store(true, Ordering::SeqCst);
    thread::scope(|scope| {
        scope.spawn(|| {
            if success {
                writer.finish();
            } else {
                writer.shutdown();
            }
        });
        stopped.recv().unwrap();
        release.send(()).unwrap();
    });
    let stats = writer.stats();
    assert_eq!((stats.queued, stats.active), (0, 0));
    (stats.writes, stats.drops, saves.load(Ordering::Relaxed))
}

#[test]
fn cancelled_command_discards_its_queue_and_successful_command_finishes_it() {
    assert_eq!(end_command(false, false), (1, 1, 1));
    assert_eq!(end_command(true, false), (2, 0, 2));
}

#[test]
fn a_store_fault_drops_the_next_queued_write_before_saving_it() {
    assert_eq!(end_command(true, true), (0, 2, 1), "writes, drops, saves");
}
