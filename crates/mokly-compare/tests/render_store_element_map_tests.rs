//! The durable store returns the exact element map after a restart.

use std::sync::Arc;

use mokly_compare::render_store::{CachedDocuments, DocumentBackend, RenderDisk, WriteOutcome};
use mokly_graph::cache::Artifact;
use mokly_graph::document_codec::EncodedView;
use mokly_graph::document_store::{ReadOutcome, StoreKey};
use mokly_graph::key::NodeKey;
use mokly_html::composition::Composed;
use mokly_html::tree::element;
use mokly_model::usage::CatalogueUsage;

#[path = "render_store_support/mod.rs"]
pub mod support;

#[test]
fn stored_element_map_survives_a_new_render_store() {
    let temporary = tempfile::tempdir().unwrap();
    let root = temporary.path().canonicalize().unwrap().join("cache");
    let store = || {
        CachedDocuments::new(
            Arc::new(RenderDisk::new(
                Arc::new(support::cache(root.clone())),
                1024 * 1024,
            )),
            "current".into(),
        )
    };
    let key = StoreKey::new(&NodeKey("screen".into()), "native-build");
    let map = concat!(
        r#"{"count":1,"regions":[],"rows":[[0,0,null,null,null,null,null,2166136261]],"#,
        r#""schemaVersion":1,"strings":["p"],"tagChecksum":3868978380}"#,
        "\n",
    )
    .as_bytes();
    let input = Artifact {
        bytes: b"<!doctype html><html><head></head><body><p></p></body></html>".to_vec(),
        elements: Some(map.into()),
        content_type: "text/html; charset=utf-8".into(),
        fragment: None,
        document: Some(Composed {
            tree: vec![element(
                "html",
                &[],
                vec![
                    element("head", &[], vec![]),
                    element("body", &[], vec![element("p", &[], vec![])]),
                ],
            )],
            usage: CatalogueUsage::Ready {
                instances: vec![],
                slots: vec![],
                ranges: vec![],
            },
            warnings: vec![],
            resources: vec![],
            components: vec![],
            links: vec![],
        }),
    };
    let record = support::document::Record {
        key: key.clone(),
        document: EncodedView::encode(&input).unwrap(),
    };
    assert_eq!(
        support::document::save(&store(), &[record]),
        WriteOutcome::Written(1)
    );
    let reopened = store();
    assert!(matches!(reopened.initialize(), ReadOutcome::Miss));
    let ReadOutcome::Hit(artifact) = reopened.load(&key) else {
        panic!("expected a durable document hit");
    };
    assert_eq!(artifact.elements.as_deref(), Some(map));
    assert_eq!(artifact.bytes, input.bytes);
}
