//! Catalogue entries retain the metadata of current and removed records.

use serde_json::json;

use crate::index_records::ViewAxes;
use crate::index_values::{ChangeKind, ColorScheme, EntryKind, Viewport};

use super::support::{parse, valid};

#[test]
fn projects_all_entry_kinds_without_decoding_prop_schemas() {
    let mut document = valid();
    document["components"][1]["propSchema"] = json!({"newKeyword": true});
    document["documents"][0]["colorSchemes"] = json!(["light", "dark"]);
    let index = parse(&document).unwrap();
    let entries = index.entries();
    assert_eq!(
        entries
            .iter()
            .map(|entry| (entry.path.as_str(), entry.kind, entry.removed))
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
        entries[1].views,
        [
            ViewAxes {
                viewport: Viewport::Mobile,
                color_scheme: ColorScheme::Light,
            },
            ViewAxes {
                viewport: Viewport::Desktop,
                color_scheme: ColorScheme::Light,
            },
        ]
    );
    assert_eq!(
        entries[2].color_schemes,
        [ColorScheme::Light, ColorScheme::Dark]
    );
    assert_eq!(entries[4].previous_path.as_deref(), Some("product/details"));
    assert_eq!(entries[4].counted_kind, Some(ChangeKind::Unmodified));
    assert_eq!(
        entries[7].steps,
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
    assert_eq!(entry.kind, EntryKind::Document);
    assert!(entry.removed);
    assert_eq!(entry.color_schemes, [ColorScheme::Dark]);
}

#[test]
fn ignores_projected_fields_that_lack_their_object_shape() {
    let mut document = valid();
    document["removedEntries"][1]["entry"]["views"] = json!([["desktop", "light"]]);
    document["useCases"][0]["steps"] = json!([["product/browse/home"]]);
    let index = parse(&document).unwrap();
    assert!(index.entries()[9].views.is_empty());
    assert!(index.entries()[7].steps.is_empty());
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
        entries[7].steps,
        ["product/browse/home", "product/browse/details"]
    );
}
