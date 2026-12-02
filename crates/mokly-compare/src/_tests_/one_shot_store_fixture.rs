//! Isolated disk and process caches for command writer tests.

use std::sync::Arc;
use std::sync::mpsc::{self, Receiver};

use mokly_git::control::{SystemClock, Token};
use mokly_graph::cache::{MemoryCache, RenderCache};
use mokly_graph::delivery_inputs::DeliveryInputs;
use mokly_graph::document_store::Persistence;
use mokly_graph::types::RenderGeneration;
use mokly_graph::workers::ThreadWorkers;
use mokly_html::composition::Composer;
use mokly_platform::flush::SystemFlush;
use mokly_platform::locks::SystemLocks;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_cache_types::entries_path;
use crate::cache::DiskCache;
use crate::cache_types::{Kind, ReporterMock};
use crate::capture_window_fixture::generation_with_composer;
use crate::render_identity::NativeIdentityMock;
use crate::render_pending::TraceStoreObserver;
use crate::render_store::{OneShotOptions, one_shot_store};
use crate::render_writer::{DocumentWriter, WriterLimits};
use crate::render_writer_control::Startup;
use crate::storage::SystemStorage;

pub(super) const CACHE_BYTES: usize = 12 * 1024 * 1024;

pub(super) struct Disk {
    cache: Arc<DiskCache>,
    capacity: u64,
    _root: TempDir,
}

impl Disk {
    pub(super) fn new(capacity: u64) -> Self {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().canonicalize().unwrap().join("cache");
        let cancellation = Arc::new(Token::default());
        let cache = Arc::new(DiskCache {
            root: path.clone(),
            source_bytes: 0,
            dependency_bytes: 0,
            storage: Arc::new(SystemStorage {
                root: path,
                cancellation: cancellation.clone(),
                flush: Arc::new(SystemFlush),
            }),
            locks: Arc::new(SystemLocks),
            clock: Arc::new(SystemClock::default()),
            cancellation,
            reporter: Arc::new(Unimock::new(
                ReporterMock::opened.each_call(matching!(_)).returns(()),
            )),
        });
        Self {
            cache,
            capacity,
            _root: root,
        }
    }

    pub(super) fn start(
        &self,
        memory: Arc<dyn RenderCache>,
    ) -> (Arc<DocumentWriter>, Receiver<()>) {
        let (idle, waiting) = mpsc::channel();
        let writer = one_shot_store(
            self.cache.clone(),
            self.cache.clone(),
            "test".into(),
            memory,
            OneShotOptions {
                capacity: self.capacity,
                writer: WriterLimits {
                    segment_bytes: 64 * 1024,
                    ..Default::default()
                },
                idle: Some(idle),
            },
            Arc::new(TraceStoreObserver),
            Startup {
                identity: Arc::new(Unimock::new(
                    NativeIdentityMock::current
                        .each_call(matching!())
                        .returns(Some([5; 32])),
                )),
                context: "test".into(),
            },
        );
        waiting.recv().unwrap();
        (Arc::new(writer), waiting)
    }

    pub(super) fn retained_bytes(&self) -> u64 {
        self.cache
            .storage
            .bundle_records(
                &entries_path(&Kind::Renders.namespace(&self.cache.root)),
                u64::MAX,
            )
            .unwrap()
            .into_iter()
            .map(|record| record.bytes)
            .sum()
    }
}

pub(super) fn memory_cache() -> Arc<MemoryCache> {
    Arc::new(MemoryCache::new(CACHE_BYTES, 0))
}

pub(super) fn generation(
    count: usize,
    cache: Arc<dyn RenderCache>,
    writer: Arc<DocumentWriter>,
    composer: Arc<dyn Composer>,
) -> Arc<dyn RenderGeneration> {
    generation_with_composer(
        count,
        DeliveryInputs {
            persistence: Some(Persistence {
                store: writer,
                javascript: None,
            }),
            ..Default::default()
        },
        composer,
        cache,
        Arc::new(ThreadWorkers::new(1).unwrap()),
    )
}
