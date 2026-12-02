//! The command writer preserves views that do not fit in a head capture.

use std::sync::{Arc, Mutex};

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::document_store::DocumentStore;
use mokly_graph::types::RenderGeneration;
use mokly_html::composition::{Composed, ComposerMock};
use mokly_html::parse;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use crate::capture_window_fixture::body;
use crate::render_writer::DocumentWriter;

use super::one_shot_store_fixture::{Disk, generation, memory_cache};
use super::{CaptureSide, capture_with_bound};

const VIEWS: usize = 3;

struct Capture {
    generation: Arc<dyn RenderGeneration>,
    writer: Arc<DocumentWriter>,
    renders: Arc<Mutex<Vec<usize>>>,
    disk: Disk,
}

impl Capture {
    fn new(capacity: u64, bound: usize) -> Self {
        let disk = Disk::new(capacity);
        let cache = memory_cache();
        let (writer, waiting) = disk.start(cache.clone());
        let waiting = Arc::new(Mutex::new(waiting));
        let idle = waiting.clone();
        let renders = Arc::new(Mutex::new(Vec::new()));
        let seen = renders.clone();
        let writing = writer.clone();
        let during_capture = Arc::new(Mutex::new(0));
        let count = during_capture.clone();
        let composer = Arc::new(Unimock::new(ComposerMock::compose.each_call(matching!(_))
            .answers_arc(Arc::new(move |_, request| {
                let index = request.entry.metadata.path.parse::<usize>().unwrap();
                let stats = writing.stats();
                if index != 0 && stats.writes + stats.queued + stats.active == index {
                    idle.lock().unwrap().recv().unwrap();
                }
                if index == VIEWS - 1 {
                    *count.lock().unwrap() = writing.stats().writes;
                }
                seen.lock().unwrap().push(index);
                let content = body(2048, index as u32 + 1);
                Ok(Composed {
                    tree: parse::html(DeliveredHtml::document(&format!("<!doctype html><html><head><title>{index}</title></head><body><p>{content}</p></body></html>"))),
                    usage: CatalogueUsage::Unavailable, warnings: vec![], resources: vec![], components: vec![], links: vec![],
                })
            }))));
        let source = generation(VIEWS, cache, writer.clone(), composer);
        let generation = capture_with_bound(source, bound, CaptureSide::Head).unwrap();
        assert_eq!(
            *during_capture.lock().unwrap(),
            2,
            "writes before the last view renders"
        );
        let stats = writer.stats();
        assert_eq!(stats.writes + stats.queued + stats.active, VIEWS);
        waiting.lock().unwrap().recv().unwrap();
        assert_eq!(writer.stats().writes, VIEWS);
        Self {
            generation,
            writer,
            renders,
            disk,
        }
    }

    fn read_from_disk(&self) -> Vec<Vec<u8>> {
        let warm = generation(
            VIEWS,
            memory_cache(),
            self.writer.clone(),
            Arc::new(Unimock::new(())),
        );
        let hits = self.writer.stats().hits;
        let bytes = output(warm.as_ref());
        assert_eq!(self.writer.stats().hits - hits, VIEWS);
        bytes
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
    let reference = Capture::new(1024 * 1024, usize::MAX);
    let expected = output(reference.generation.as_ref());
    let capture = Capture::new(1024 * 1024, 3 * 1024);
    assert_eq!(capture.generation.comparison_capture().unwrap().views, 1);
    assert_eq!(output(capture.generation.as_ref()), expected);
    assert_eq!(capture.read_from_disk(), expected);
    assert_eq!(*capture.renders.lock().unwrap(), [0, 1, 2]);
}

#[test]
fn head_capture_reuses_held_documents_above_the_bound_and_evicts_at_command_end() {
    let capacity = 5 * 1024;
    let capture = Capture::new(capacity, 3 * 1024);
    assert!(
        capture.disk.retained_bytes() > capacity,
        "the running command must keep its entries"
    );
    let expected = output(capture.generation.as_ref());
    assert_eq!(expected.len(), 3);
    assert_eq!(capture.read_from_disk(), expected);
    assert_eq!(*capture.renders.lock().unwrap(), [0, 1, 2]);
    capture.writer.finish();
    assert!(
        capture.disk.retained_bytes() <= capacity,
        "command cleanup must evict to the bound"
    );
}
