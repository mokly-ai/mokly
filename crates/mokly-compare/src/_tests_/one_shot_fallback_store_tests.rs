//! An earlier queued key cannot export a later composition that fails its resource walk.

use std::sync::Arc;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_graph::cache::{Artifact, RenderCache};
use mokly_graph::document_store::DocumentStore;
use mokly_graph::key::NodeKey;
use mokly_html::composition::{Composed, ComposerMock};
use mokly_html::parse;
use mokly_model::usage::CatalogueUsage;
use unimock::{MockFn, Unimock, matching};

use super::one_shot_store_fixture::{CACHE_BYTES, Disk, generation, memory_cache};

fn page(body: &str) -> Composed {
    Composed {
        tree: parse::html(DeliveredHtml::document(&format!(
            "<!doctype html><html><head><title>Page</title></head><body>{body}</body></html>"
        ))),
        usage: CatalogueUsage::Unavailable,
        warnings: vec![],
        resources: vec![],
        components: vec![],
        links: vec![],
    }
}

#[test]
fn a_fallback_with_a_missing_resource_cannot_reach_the_next_command() {
    let disk = Disk::new(1024 * 1024);
    let memory = memory_cache();
    let (writer, waiting) = disk.start(memory.clone());
    let composer = Arc::new(Unimock::new((
        ComposerMock::compose
            .next_call(matching!(_))
            .returns(Ok(page("<p>Complete first render</p>"))),
        ComposerMock::compose
            .next_call(matching!(_))
            .returns(Ok(page("<img src='missing.svg'>"))),
        ComposerMock::compose
            .next_call(matching!(_))
            .returns(Ok(page("<p>Complete first render</p>"))),
    )));
    let source = generation(1, memory.clone(), writer.clone(), composer.clone());
    let (route, plan) = source.plans().first_key_value().unwrap();
    let original = {
        let _hold = writer.activity().enter();
        waiting.recv().unwrap();
        assert_eq!(source.render_all().unwrap().documents, 1);
        assert_eq!(writer.stats().queued, 1);
        let original = memory.get(&plan.key).unwrap();

        for label in ["first pressure artifact", "second pressure artifact"] {
            memory.insert(
                NodeKey(label.into()),
                Arc::new(Artifact {
                    bytes: vec![0; CACHE_BYTES / 2],
                    content_type: "application/octet-stream".into(),
                    document: None,
                    fragment: None,
                }),
            );
        }
        assert!(
            !memory.contains(&plan.key),
            "the first composition must leave the cache"
        );
        let fallback = source.comparison_document(route).unwrap();
        assert!(String::from_utf8_lossy(&fallback.bytes).contains("missing.svg"));
        original
    };
    writer.finish();

    let clean_memory = memory_cache();
    let (later, _) = disk.start(clean_memory.clone());
    let next = generation(1, clean_memory, later.clone(), composer);
    let output = next.comparison_document(route).unwrap();
    assert_eq!(
        (
            writer.stats().writes,
            later.stats().hits,
            output.bytes == original.bytes
        ),
        (0, 0, true),
        "the later command must render instead of restoring the fallback"
    );
}
