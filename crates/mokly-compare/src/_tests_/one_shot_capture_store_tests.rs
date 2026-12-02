//! The same graph supplies a limited head capture and the static document reads.

use std::sync::{Arc, Mutex};

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_git::control::{SystemClock, Token};
use mokly_graph::cache::{Artifact, RenderCacheMock};
use mokly_graph::delivery_inputs::DeliveryInputs;
use mokly_graph::document_codec::EncodedView;
use mokly_graph::document_store::{DocumentStoreMock, OfferOutcome, Persistence};
use mokly_graph::key::NodeKey;
use mokly_graph::types::RenderGeneration;
use mokly_html::composition::{Composed, ComposerMock};
use mokly_html::parse;
use mokly_model::usage::CatalogueUsage;
use mokly_platform::flush::SystemFlush;
use mokly_platform::locks::SystemLocks;
use tempfile::TempDir;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_cache_types::BundleRecord;
use crate::cache::DiskCache;
use crate::cache_types::ReporterMock;
use crate::capture_window_fixture::{body, generation_with_composer};
use crate::render_segment_buffer::{Append, SegmentBuffer};
use crate::render_store::{CachedDocuments, DocumentBackend, RenderDisk, WriteOutcome};
use crate::storage::SystemStorage;

use super::{CaptureSide, capture_with_bound};

type Cached = Arc<Mutex<Option<(NodeKey, Arc<Artifact>)>>>;

struct Fixture {
    root: TempDir,
    cache: Arc<DiskCache>,
    documents: Arc<CachedDocuments>,
    renders: Arc<Mutex<Vec<usize>>>,
    latest: Cached,
}

impl Fixture {
    fn new(capacity: u64) -> Self {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("cache");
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
        let disk =
            Arc::new(RenderDisk::new(cache.clone(), capacity).with_command_leases(cache.clone()));
        let documents = Arc::new(CachedDocuments::new(disk, "test".into()).for_command());
        let _ = documents.initialize();
        Self {
            root,
            cache,
            documents,
            renders: Arc::default(),
            latest: Arc::default(),
        }
    }

    fn capture(&self, bound: usize) -> Arc<dyn RenderGeneration> {
        let renders = self.renders.clone();
        let composer = Arc::new(Unimock::new(ComposerMock::compose.each_call(matching!(_))
            .answers_arc(Arc::new(move |_, request| {
                let index = request.entry.metadata.path.parse::<usize>().unwrap();
                renders.lock().unwrap().push(index);
                let content = body(2048, index as u32 + 1);
                Ok(Composed {
                    tree: parse::html(DeliveredHtml::document(&format!("<!doctype html><html><head><title>{index}</title></head><body><p>{content}</p></body></html>"))),
                    usage: CatalogueUsage::Unavailable, warnings: vec![], resources: vec![], components: vec![], links: vec![],
                })
            }))));
        let get = self.latest.clone();
        let insert = self.latest.clone();
        let cache = Arc::new(Unimock::new((
            RenderCacheMock::get
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, key| {
                    let value = get.lock().unwrap();
                    value
                        .as_ref()
                        .filter(|(current, _)| current == key)
                        .map(|(_, artifact)| artifact.clone())
                })),
            RenderCacheMock::insert
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, key, artifact| {
                    *insert.lock().unwrap() = Some((key, artifact));
                })),
        )));
        let latest = self.latest.clone();
        let read = self.documents.clone();
        let write = self.documents.clone();
        let store = Arc::new(
            Unimock::new((
                DocumentStoreMock::identity
                    .each_call(matching!())
                    .returns(Some("native".into())),
                DocumentStoreMock::writes_during_capture
                    .each_call(matching!())
                    .returns(true)
                    .at_least_times(0),
                DocumentStoreMock::load
                    .each_call(matching!(_))
                    .answers_arc(Arc::new(move |_, key| read.load(key))),
                DocumentStoreMock::offer
                    .each_call(matching!(_, _))
                    .answers_arc(Arc::new(move |_, key, document| {
                        let value = latest.lock().unwrap();
                        let Some((_, artifact)) =
                            value.as_ref().filter(|(current, _)| current == &document)
                        else {
                            return OfferOutcome::Dropped;
                        };
                        let mut buffer = SegmentBuffer::new(64 * 1024).unwrap();
                        let encoded = EncodedView::encode(artifact).unwrap();
                        assert_eq!(buffer.append(&key, &encoded, None), Append::Added);
                        match write.save(&buffer.finish("test").unwrap()) {
                            WriteOutcome::Written(1) => OfferOutcome::Queued,
                            _ => OfferOutcome::Dropped,
                        }
                    })),
            ))
            .no_verify_in_drop(),
        );
        let source = generation_with_composer(
            3,
            DeliveryInputs {
                persistence: Some(Persistence {
                    store,
                    javascript: None,
                }),
                ..Default::default()
            },
            composer,
            cache,
            Arc::new(Unimock::new(())),
        );
        let captured = capture_with_bound(source, bound, CaptureSide::Head).unwrap();
        *self.latest.lock().unwrap() = None;
        captured
    }

    fn retained_bytes(&self) -> u64 {
        self.cache
            .storage
            .bundle_records(&self.root.path().join("cache/renders/entries"), u64::MAX)
            .unwrap()
            .into_iter()
            .map(|record: BundleRecord| record.bytes)
            .sum()
    }
}

fn output(generation: &dyn RenderGeneration) -> Vec<Vec<u8>> {
    generation
        .plans()
        .keys()
        .map(|route| generation.render(route).unwrap().bytes.clone())
        .collect()
}

#[test]
fn head_capture_keeps_one_view_and_reads_omitted_views_without_rendering_again() {
    let reference = Fixture::new(1024 * 1024);
    let expected = output(reference.capture(usize::MAX).as_ref());
    let fixture = Fixture::new(1024 * 1024);
    let captured = fixture.capture(3 * 1024);
    assert_eq!(captured.comparison_capture().unwrap().views, 1);
    assert_eq!(output(captured.as_ref()), expected);
    assert_eq!(*fixture.renders.lock().unwrap(), [0, 1, 2]);
}

#[test]
fn head_capture_reuses_held_documents_above_the_bound_and_evicts_at_command_end() {
    let capacity = 5 * 1024;
    let fixture = Fixture::new(capacity);
    let captured = fixture.capture(3 * 1024);
    assert!(
        fixture.retained_bytes() > capacity,
        "the running command must keep its entries"
    );
    assert_eq!(output(captured.as_ref()).len(), 3);
    assert_eq!(*fixture.renders.lock().unwrap(), [0, 1, 2]);
    fixture.documents.finish().unwrap();
    assert!(
        fixture.retained_bytes() <= capacity,
        "command cleanup must evict to the bound"
    );
}
