//! Catalogue entries keep the metadata of current and removed records.

use std::mem::size_of;

use serde_json::{Value, json};

use super::{CatalogueEntries, Entry, EntryDetails};
use crate::entries_document::ViewedRecord;
use crate::error::{Error, Result};
use crate::index_records::ViewAxes;
use crate::index_values::{ChangeKind, ChangesStatus, ColorScheme, EntryKind, Viewport};
use crate::limits::Limits;

fn valid() -> Value {
    serde_json::from_slice(include_bytes!("../../fixtures/catalogue.json")).unwrap()
}

fn parse(document: &Value) -> Result<CatalogueEntries> {
    CatalogueEntries::parse(&serde_json::to_vec(document).unwrap(), Limits::default())
}

fn steps(entry: &Entry) -> Vec<&str> {
    match &entry.details {
        EntryDetails::UseCase(steps) => steps.iter().map(AsRef::as_ref).collect(),
        details => panic!("not a use case: {details:?}"),
    }
}

#[test]
fn projects_all_entry_kinds_without_decoding_prop_schemas() {
    let mut document = valid();
    document["components"][1]["propSchema"] = json!({"newKeyword": true});
    document["documents"][0]["colorSchemes"] = json!(["light", "dark"]);
    let index = parse(&document).unwrap();
    let entries = index.entries();
    assert_eq!(index.changes_status(), ChangesStatus::Ready);
    assert_eq!(
        entries
            .iter()
            .map(|entry| (&*entry.path, entry.kind(), entry.removed))
            .collect::<Vec<_>>(),
        [
            ("components/action", EntryKind::Component, false),
            ("components/action/default", EntryKind::Component, false),
            ("product", EntryKind::Document, false),
            ("guide", EntryKind::Page, false),
            ("product/browse/details", EntryKind::Screen, false),
            ("product/browse/home", EntryKind::Screen, false),
            ("product/browse/home/empty", EntryKind::Screen, false),
            ("tour", EntryKind::UseCase, false),
            ("product/removed-page", EntryKind::Page, true),
            ("product/browse/home/retired", EntryKind::Screen, true),
        ]
    );
    assert_eq!(entries[1].variant_of.as_deref(), Some("components/action"));
    assert_eq!(
        entries[1].details,
        EntryDetails::Component(
            [Viewport::Mobile, Viewport::Desktop]
                .map(|viewport| ViewAxes {
                    viewport,
                    color_scheme: ColorScheme::Light,
                })
                .into()
        )
    );
    assert_eq!(
        entries[2].details,
        EntryDetails::Document([ColorScheme::Light, ColorScheme::Dark].into())
    );
    assert_eq!(entries[4].previous_path.as_deref(), Some("product/details"));
    assert_eq!(entries[4].counted_kind, Some(ChangeKind::Unmodified));
    assert_eq!(
        steps(&entries[7]),
        ["product/browse/home", "product/browse/details"]
    );
    assert_eq!(entries[9].counted_kind, Some(ChangeKind::Removed));
}

#[test]
fn projects_the_color_schemes_of_removed_documents() {
    let mut document = valid();
    document["removedEntries"][0]["entry"]["kind"] = json!("document");
    document["removedEntries"][0]["entry"]["colorSchemes"] = json!(["dark"]);
    let index = parse(&document).unwrap();
    let entry = &index.entries()[8];
    assert!(entry.removed);
    assert_eq!(
        entry.details,
        EntryDetails::Document([ColorScheme::Dark].into())
    );
}

#[test]
fn leaves_out_removed_entries_of_an_unknown_kind() {
    let mut document = valid();
    document["removedEntries"][0]["entry"]["kind"] = json!("chapter");
    let index = parse(&document).unwrap();
    assert_eq!(index.entries().len(), 9);
}

#[test]
fn ignores_optional_fields_that_lack_their_object_shape() {
    let mut document = valid();
    document["removedEntries"][1]["entry"]["views"] = json!([["desktop", "light"]]);
    document["useCases"][0]["steps"] = json!([["product/browse/home"]]);
    let index = parse(&document).unwrap();
    assert_eq!(
        index.entries()[9].details,
        EntryDetails::Screen(Box::default())
    );
    assert!(steps(&index.entries()[7]).is_empty());
}

#[test]
fn omits_invalid_optional_entry_paths_without_rejecting_the_index() {
    let mut document = valid();
    document["components"][1]["variantOf"] = json!("a".repeat(1_025));
    document["screens"][2]["variantOf"] = json!("../home");
    document["removedEntries"][1]["entry"]["variantOf"] =
        json!(std::iter::repeat_n("a", 65).collect::<Vec<_>>().join("/"));
    document["useCases"][0]["steps"] = json!([
        {"screenPath": "product/browse/home"},
        {"screenPath": "../home"},
        {"screenPath": "product/browse/details"}
    ]);
    let index = parse(&document).unwrap();
    let entries = index.entries();
    assert_eq!(entries[1].variant_of, None);
    assert_eq!(entries[6].variant_of, None);
    assert_eq!(entries[9].variant_of, None);
    assert_eq!(
        steps(&entries[7]),
        ["product/browse/home", "product/browse/details"]
    );
}

#[test]
fn refuses_the_indexes_that_the_receiver_refuses() {
    let mut document = valid();
    document["screens"][0]["title"] = json!("");
    assert!(matches!(parse(&document), Err(Error::Invalid { .. })));
    document["schemaVersion"] = json!(10);
    assert!(matches!(
        parse(&document),
        Err(Error::UnsupportedVersion {
            version: Some(10),
            ..
        })
    ));
}

/// The API sizing counts these bytes once for each of the screens that the node quota allows.
#[test]
fn records_keep_the_size_that_the_api_sizing_counts() {
    assert!(size_of::<ViewedRecord>() <= 88);
    assert!(size_of::<Entry>() <= 96);
}
