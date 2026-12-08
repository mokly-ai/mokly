//! The buffer charge stays fixed as changed-view usage records accumulate.

use std::collections::BTreeMap;

use mokly_compare::projection_workspace::BeforeUsage;
use mokly_model::data::DataValue;
use mokly_model::limits::MAX_DEPTH;
use mokly_model::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord,
    ComponentRangeTarget,
};
use mokly_model::wire_props;

use super::UsageStore;
use crate::comparison_scratch::StoredBytes;
use crate::stage_support::writer_with_spill_limit;

#[test]
fn many_changed_views_keep_usage_within_the_buffer_limit() {
    const LIMIT: usize = 256;
    const VIEWS: usize = 64;
    let (stage, writes) = writer_with_spill_limit(0);
    let mut pending = stage.comparison().unwrap();
    pending
        .write("snapshots/before/page.html", b"before")
        .unwrap();
    let mut store = UsageStore::new(pending.scratch(".before-usage", LIMIT));
    let sample = |index| CatalogueUsage::Ready {
        instances: vec![],
        slots: vec![],
        ranges: vec![ComponentRangeRecord {
            id: format!("r-{index}"),
            target: ComponentRangeTarget::Root,
            parent_id: None,
        }],
    };
    for index in 0..VIEWS {
        store
            .save(&format!("page-{index}/index.desktop.html"), &sample(index))
            .unwrap();
        let buffered: usize = store
            .records
            .values()
            .map(|record| match record {
                StoredBytes::Buffered(bytes) => bytes.len(),
                StoredBytes::Spilled { .. } => 0,
            })
            .sum();
        assert!(
            buffered <= LIMIT,
            "buffered {buffered} bytes after view {index}"
        );
    }
    assert_eq!(store.records.len(), VIEWS);
    assert!(matches!(
        store.records["page-0/index.desktop.html"],
        StoredBytes::Buffered(_)
    ));
    assert!(matches!(
        store.records["page-63/index.desktop.html"],
        StoredBytes::Spilled { .. }
    ));
    assert_eq!(
        store.usage("page-0/index.desktop.html").unwrap(),
        Some(sample(0))
    );
    assert_eq!(
        store.usage("page-63/index.desktop.html").unwrap(),
        Some(sample(63))
    );
    store.discard().unwrap();
    let root = pending.finish().unwrap();
    let artifact = stage.finish(None).unwrap();
    let writes = writes.lock().unwrap();
    assert_eq!(writes.reads.len(), 1);
    assert_eq!(writes.removed, [".before-usage"]);
    assert_eq!(artifact.ownership.files.len(), 1);
    assert_eq!(
        artifact.ownership.files[0].path,
        format!("{root}snapshots/before/page.html")
    );
    assert!(
        writes
            .files
            .iter()
            .all(|file| !file.path.starts_with(".before-usage/"))
    );
}

#[test]
fn spilled_usage_preserves_props_at_the_supported_depth() {
    let mut value = DataValue::Null;
    for _ in 0..MAX_DEPTH - 1 {
        value = DataValue::Object(BTreeMap::from([("child".into(), value)]));
    }
    let usage = CatalogueUsage::Ready {
        instances: vec![ComponentInstanceRecord {
            key: "instance".into(),
            id: "card".into(),
            component_id: "card".into(),
            owner: ComponentInputOwner::Entry,
            slot_key: None,
            order: 0,
            props: wire_props::encode(&BTreeMap::from([("deep".into(), value)])),
            props_key: "props".into(),
            source: None,
        }],
        slots: vec![],
        ranges: vec![],
    };
    let (stage, _) = writer_with_spill_limit(0);
    stage.write_file("static/head.html", b"head").unwrap();
    let pending = stage.comparison().unwrap();
    let mut store = UsageStore::new(pending.scratch(".before-usage", 0));
    let route = "nested/index.desktop.html";
    store.save(route, &usage).unwrap();

    let decoded = store.usage(route).map_err(|error| error.to_string());
    store.discard().unwrap();
    assert_eq!(decoded, Ok(Some(usage)));
}
