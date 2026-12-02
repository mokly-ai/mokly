//! Optional lossless document segments over the common cache publication rules.

use std::collections::{BTreeMap, VecDeque};
use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(any(test, feature = "mock"))]
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};

use arc_swap::ArcSwapOption;
use mokly_graph::cache::RenderCache;
use mokly_graph::document_store::{EntryFault, ReadOutcome, StoreKey};
use mokly_sidecar::bundle_store::RecordToken;

use crate::bundle_cache_types::{Mutation, RawRead};
use crate::cache::DiskCache;
use crate::error::Result;
use crate::render_leases::RenderLeases;
use crate::render_pending::StoreObserver;
use crate::render_segment_buffer::BuiltSegment;
use crate::render_writer::{DocumentWriter, WriterLimits};
use crate::render_writer_control::{Preparation, Startup};

/// Fixed production disk bound, independent of the process render cache.
pub const CAPACITY: u64 = 2 * 1024 * 1024 * 1024;

const SERVE_INDEX_LIMIT: usize = 16_384;

/// Disk and writer limits for a build or publication.
pub struct OneShotOptions {
    /// Retained segment bytes before command holds.
    pub capacity: u64,
    /// Pending key and segment encoding limits.
    pub writer: WriterLimits,
    /// Observe each time the writer waits for work without the pending lock.
    #[cfg(any(test, feature = "mock"))]
    pub idle: Option<Sender<()>>,
}

impl Default for OneShotOptions {
    fn default() -> Self {
        Self {
            capacity: CAPACITY,
            writer: WriterLimits::default(),
            #[cfg(any(test, feature = "mock"))]
            idle: None,
        }
    }
}

/// Open a one-shot disk store, hold its segments, and start its command writer.
pub fn one_shot_store(
    active: Arc<DiskCache>,
    cleanup: Arc<DiskCache>,
    version: String,
    cache: Arc<dyn RenderCache>,
    options: OneShotOptions,
    observer: Arc<dyn StoreObserver>,
    startup: Startup,
) -> DocumentWriter {
    let disk = RenderDisk::new(active, options.capacity).with_command_leases(cleanup);
    let backend = Arc::new(CachedDocuments::new(Arc::new(disk), version).for_command());
    #[cfg(any(test, feature = "mock"))]
    let idle = options.idle;
    #[cfg(not(any(test, feature = "mock")))]
    let idle = None;
    DocumentWriter::start(
        backend,
        cache,
        options.writer,
        observer,
        Some(Preparation::OneShot(startup)),
        idle,
    )
}

/// A completed optional segment write.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum WriteOutcome {
    /// Every document in the batch was durably published.
    Written(usize),
    /// Published documents remain valid after a maintenance fault.
    WrittenWithStoreFault(usize),
    /// A normal admission condition prevented publication.
    Skipped,
    /// A store fault disabled later operations.
    Unavailable,
}

/// Common raw cache operations, with inventory only at segment initialization.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = SegmentCacheMock))]
pub trait SegmentCache: Send + Sync {
    /// Completed segments in oldest-first order, or none when initialization is contended.
    fn entries(&self) -> Result<Option<Vec<String>>>;
    /// Read one segment and lease it when command holds are enabled.
    /// A contended entry file lock ends the read without a wait.
    fn read(&self, key: &str) -> Result<RawRead>;
    /// Read segment metadata without changing its access order.
    fn inspect(&self, key: &str) -> Result<RawRead>;
    /// Publish one bounded durable segment.
    fn replace(&self, key: &str, bytes: &[u8]) -> Result<Mutation>;
    /// Find the publication of a segment held by the current command.
    fn retained_publication(&self, _key: &str) -> Option<RecordToken> {
        None
    }
    /// Reject only the observed publication.
    fn invalidate(&self, key: &str, token: Option<RecordToken>) -> Result<Mutation>;
    /// Release command holds immediately when this store cannot be used again.
    fn release_leases(&self) {}
    /// Release command leases and restore the retained bound.
    fn finish(&self) -> Result<()> {
        Ok(())
    }
}

/// Host render kind, sharing existing storage, locks, and durability.
pub struct RenderDisk {
    pub(crate) cache: Arc<DiskCache>,
    pub(crate) capacity: u64,
    pub(crate) ready: AtomicBool,
    pub(crate) initial: Mutex<Option<Vec<String>>>,
    pub(crate) leases: Option<RenderLeases>,
}

impl RenderDisk {
    /// Compose the common cache with a fixed byte bound.
    pub fn new(cache: Arc<DiskCache>, capacity: u64) -> Self {
        Self {
            cache,
            capacity,
            ready: AtomicBool::new(false),
            initial: Mutex::new(None),
            leases: None,
        }
    }

    /// Hold the entries used by one command, with a cache for final cleanup.
    pub fn with_command_leases(mut self, cleanup: Arc<DiskCache>) -> Self {
        self.leases = Some(RenderLeases::new(self.cache.clone(), cleanup));
        self
    }
}

/// Storage service used by the bounded writer and persistent reads.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = DocumentBackendMock))]
pub trait DocumentBackend: Send + Sync {
    /// Build the startup index before the first document batch, without a render wait.
    fn initialize(&self) -> ReadOutcome {
        ReadOutcome::Miss
    }
    /// Probe the prepared index without IO, decoding, or access-order changes.
    fn contains(&self, _key: &StoreKey) -> bool {
        false
    }
    /// Read one complete document from its retained segment.
    fn load(&self, key: &StoreKey) -> ReadOutcome;
    /// Envelope version used by the appending writer.
    fn version(&self) -> &str;
    /// Publish an already built segment while its fixed workspace remains charged.
    fn save(&self, segment: &BuiltSegment<'_>) -> WriteOutcome;
    /// Release command-owned entries after the writer joins.
    fn finish(&self) -> Result<()> {
        Ok(())
    }
}

/// Versioned segment reader with a process-local document index.
pub struct CachedDocuments {
    pub(crate) cache: Arc<dyn SegmentCache>,
    pub(crate) version: String,
    /// Complete bounded metadata, absent until startup inventory has finished.
    pub(crate) index: ArcSwapOption<BTreeMap<StoreKey, SegmentPosition>>,
    /// Startup, writer inspection, and adoption publish only while this owner is held.
    pub(crate) maintenance: Mutex<()>,
    pub(crate) faults: Mutex<VecDeque<EntryFault>>,
    pub(crate) enabled: AtomicBool,
    pub(crate) index_limit: usize,
    pub(crate) one_shot: bool,
}

#[derive(Clone)]
pub(crate) struct SegmentPosition {
    pub(crate) segment: Arc<SegmentIdentity>,
    pub(crate) offset: u64,
    pub(crate) length: u64,
    pub(crate) digest: String,
}

pub(crate) struct SegmentIdentity {
    pub(crate) key: String,
    pub(crate) header_digest: [u8; 32],
    pub(crate) token: RecordToken,
    pub(crate) bytes: u64,
    pub(crate) start: u64,
}

impl CachedDocuments {
    /// Keep the graph boundary independent of segment granularity.
    pub fn new(cache: Arc<dyn SegmentCache>, version: String) -> Self {
        Self {
            cache,
            version,
            index: ArcSwapOption::empty(),
            maintenance: Mutex::new(()),
            faults: Mutex::new(VecDeque::new()),
            enabled: AtomicBool::new(true),
            index_limit: SERVE_INDEX_LIMIT,
            one_shot: false,
        }
    }

    /// Index all stored keys a one-shot command can read back during assembly.
    pub fn for_command(mut self) -> Self {
        self.index_limit = usize::MAX;
        self.one_shot = true;
        self
    }
}

impl DocumentBackend for CachedDocuments {
    fn initialize(&self) -> ReadOutcome {
        self.prepare_documents()
    }
    fn contains(&self, key: &StoreKey) -> bool {
        self.enabled.load(Ordering::Acquire)
            && self
                .index
                .load()
                .as_ref()
                .is_some_and(|entries| entries.contains_key(key))
    }
    fn load(&self, key: &StoreKey) -> ReadOutcome {
        self.read_document(key)
    }
    fn version(&self) -> &str {
        &self.version
    }
    fn save(&self, segment: &BuiltSegment<'_>) -> WriteOutcome {
        self.save_segment(segment)
    }
    fn finish(&self) -> Result<()> {
        self.cache.finish()
    }
}

#[cfg(test)]
#[path = "_tests_/render_store_boundary_tests.rs"]
mod render_store_boundary_tests;

#[cfg(test)]
#[path = "_tests_/render_store_fault_tests.rs"]
mod render_store_fault_tests;

#[cfg(test)]
#[path = "_tests_/render_store_cancellation_tests.rs"]
mod render_store_cancellation_tests;

#[cfg(test)]
#[path = "_tests_/render_store_concurrency_tests.rs"]
mod render_store_concurrency_tests;

#[cfg(test)]
#[path = "_tests_/render_store_adoption_tests.rs"]
mod render_store_adoption_tests;
