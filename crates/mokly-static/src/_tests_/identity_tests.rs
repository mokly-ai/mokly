//! Identity zeroes only public top-level fences and sorts by UTF-16 path order.

use std::collections::BTreeMap;

use mokly_model::axes::EntryKind;
use mokly_model::canonical;
use mokly_model::catalogue::{CatalogueModel, EntryContent, ModelEntry};
use mokly_model::output::validation::{MARKER, digest};
use mokly_model::projection::{self, Publication};
use mokly_model::public_detail::{DetailEntry, EntryDetail};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::readers;
use mokly_model::review::EntryChangeReason;
use serde_json::{Value, json};
use unimock::Unimock;

use crate::identity::{finalize, json};
use crate::stage_support::{active, writer, writer_at};

fn index() -> CatalogueReadModel {
    projection::index(
        &CatalogueModel {
            entries: vec![],
            folders: vec![],
            sources: vec![],
            color_schemes: vec![],
        },
        &[],
        &Publication {
            config_path: "mokly.config.json".into(),
            deployment_id: "e".repeat(64),
            revision: 0,
            base: None,
            changes_status: ChangesStatus::Disabled,
            live_generation: None,
        },
    )
}

fn page_index(paths: &[&str]) -> CatalogueReadModel {
    projection::index(
        &CatalogueModel {
            entries: paths
                .iter()
                .map(|path| ModelEntry {
                    metadata: serde_json::from_value(json!({
                        "path": path,
                        "title": path,
                        "description": "",
                        "tags": [],
                        "relatedDocs": [],
                        "isIndex": false,
                        "source": {"path": format!("specs/{path}.page.html"), "line": 1, "column": 1},
                        "rootIndex": 0
                    }))
                    .unwrap(),
                    content: EntryContent::Page,
                })
                .collect(),
            folders: vec![],
            sources: vec![],
            color_schemes: vec![],
        },
        &[],
        &Publication {
            config_path: "mokly.config.json".into(),
            deployment_id: "e".repeat(64),
            revision: 0,
            base: None,
            changes_status: ChangesStatus::Disabled,
            live_generation: None,
        },
    )
}

fn page_detail(index: &CatalogueReadModel, path: &str) -> EntryDetail {
    EntryDetail {
        schema_version: 5,
        identity: index.identity.clone(),
        detail_id: String::new(),
        revision: Some(0),
        entry: DetailEntry {
            path: path.into(),
            kind: EntryKind::Page,
            snapshot_id: None,
        },
        views: vec![],
        details: Default::default(),
        props: None,
        prop_schema: None,
        controls: None,
        document_key: Some("d".repeat(64)),
        document_keys: None,
        reasons: None,
        before: None,
        resource_evidence: None,
        workspace: None,
        control_order: None,
    }
}
#[test]
fn output_identity_is_order_and_location_independent_and_sensitive_to_content() {
    let generation = Unimock::new(());
    let mut a = index();
    let mut b = index();
    let seed = [
        ("z", b"deploymentId is consumer content".as_slice()),
        ("a", b"a".as_slice()),
    ];
    let (mut first, first_writes) = writer_at("/one", active());
    for (path, bytes) in seed {
        first.write(path, bytes).unwrap();
    }
    let (mut second, second_writes) = writer_at("/two", active());
    for (path, bytes) in seed.into_iter().rev() {
        second.write(path, bytes).unwrap();
    }
    finalize(&mut a, &BTreeMap::new(), &mut first, &generation, &|_| {}).unwrap();
    finalize(&mut b, &BTreeMap::new(), &mut second, &generation, &|_| {}).unwrap();
    assert_eq!(a.deployment_id, b.deployment_id);
    first.finish(None).unwrap();
    second.finish(None).unwrap();
    let first_writes = first_writes.lock().unwrap();
    let second_writes = second_writes.lock().unwrap();
    assert_eq!(
        first_writes.sorted()["mokly-viewer/index.json"],
        second_writes.sorted()["mokly-viewer/index.json"]
    );
    assert_eq!(
        first_writes.sorted()[MARKER],
        second_writes.sorted()[MARKER]
    );
    let mut zero = a.clone();
    zero.deployment_id = "0".repeat(64);
    let hashes = vec![
        ("a", digest(b"a")),
        ("mokly-viewer/index.json", digest(&json(&zero))),
        ("z", digest(b"deploymentId is consumer content")),
    ];
    assert_eq!(a.deployment_id, digest(&json(&hashes)));
    let (mut changed, _) = writer(active());
    changed.write("a", b"changed").unwrap();
    changed.write("z", seed[0].1).unwrap();
    finalize(&mut b, &BTreeMap::new(), &mut changed, &generation, &|_| {}).unwrap();
    assert_ne!(a.deployment_id, b.deployment_id);
}

#[test]
fn finalize_reuses_unchanged_detail_bytes_and_ids_and_hashes_typed_details() {
    let generation = Unimock::new(());
    let paths = ["one", "two"];
    let mut first_index = page_index(&paths);
    let first_details = paths
        .iter()
        .map(|path| ((*path).into(), page_detail(&first_index, path)))
        .collect();
    let (mut first, first_files) = writer(active());
    finalize(
        &mut first_index,
        &first_details,
        &mut first,
        &generation,
        &|_| {},
    )
    .unwrap();

    let mut second_index = page_index(&paths);
    let mut second_details = paths
        .iter()
        .map(|path| ((*path).into(), page_detail(&second_index, path)))
        .collect::<BTreeMap<_, _>>();
    second_details.get_mut("one").unwrap().reasons = Some(vec![EntryChangeReason::Material]);
    let (mut second, second_files) = writer(active());
    finalize(
        &mut second_index,
        &second_details,
        &mut second,
        &generation,
        &|_| {},
    )
    .unwrap();
    let first_files = first_files.lock().unwrap();
    let second_files = second_files.lock().unwrap();

    assert_eq!(
        first_files.sorted()["mokly-viewer/entries/two.json"],
        second_files.sorted()["mokly-viewer/entries/two.json"]
    );
    assert_eq!(
        first_index.pages[1].detail_id,
        second_index.pages[1].detail_id
    );
    assert_ne!(
        first_index.pages[0].detail_id,
        second_index.pages[0].detail_id
    );
    for (index, files) in [(&first_index, &first_files), (&second_index, &second_files)] {
        let files = files.sorted();
        for path in paths {
            let text =
                std::str::from_utf8(files[format!("mokly-viewer/entries/{path}.json").as_str()])
                    .unwrap();
            let detail = readers::detail(text).unwrap().remove(0);
            let wire: Value = serde_json::from_str(text).unwrap();
            assert_eq!(detail.detail_id, canonical::detail_id(&wire).unwrap());
            assert_eq!(
                index
                    .pages
                    .iter()
                    .find(|entry| entry.entry.path == path)
                    .unwrap()
                    .detail_id,
                detail.detail_id
            );
        }
    }
}
