//! A file omits its workspace and usage lists while an input of the lists is unproven.

use std::collections::BTreeMap;

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::detail_encoding::{self, FamilyOutput};
use mokly_model::public_detail::{DetailView, EntryDetail};
use mokly_model::review::ReviewState;
use mokly_model::usage::CatalogueUsage;
use serde_json::Value;

use crate::comparison_types::ComparisonResult;
use crate::{projection_removed, projection_workspace};

use super::historical_support::historical;
use super::support::{classified, details, entry, result};

/// The kept component `button` changed, and the component `old` and the screen `checkout`
/// were removed.
fn comparison() -> ComparisonResult {
    let mut checkout = classified("checkout", EntryKind::Screen, ReviewState::Removed);
    checkout.documents.clear();
    result(
        vec![
            entry("button", EntryKind::Component, None),
            entry("checkout", EntryKind::Screen, None),
            entry("old", EntryKind::Component, None),
        ],
        vec![entry("button", EntryKind::Component, None)],
        vec![
            classified("button", EntryKind::Component, ReviewState::Changed),
            checkout,
            classified("old", EntryKind::Component, ReviewState::Removed),
        ],
    )
}

fn removed(result: &ComparisonResult, usage: CatalogueUsage) -> BTreeMap<String, EntryDetail> {
    let mut details = historical(result);
    details.retain(|_, detail| detail.entry.snapshot_id.is_some());
    for detail in details.values_mut() {
        detail.workspace = None;
    }
    details.get_mut("checkout").unwrap().views = vec![DetailView {
        viewport: Viewport::Desktop,
        color_scheme: ColorScheme::Light,
        document_key: "c".repeat(64),
        usage,
        state: None,
        ignored_ids: None,
        resource_evidence: None,
        same_document: None,
        live: None,
    }];
    projection_removed::workspaces(&mut details);
    projection_workspace::apply(&mut details, result).unwrap();
    details
}

/// Which of the two lists and the entry workspace the file of `old` holds.
fn fields(bytes: &[u8]) -> [bool; 3] {
    let file: Value = serde_json::from_slice(bytes).unwrap();
    [
        file.get("usedBy").is_some(),
        file.get("affected").is_some(),
        file["entries"][0].get("workspace").is_some(),
    ]
}

fn ready() -> CatalogueUsage {
    CatalogueUsage::Ready {
        instances: vec![],
        slots: vec![],
        ranges: vec![],
    }
}

#[test]
fn a_removed_component_file_omits_its_lists_when_a_removed_view_has_no_ready_usage() {
    let result = comparison();
    for (usage, proven) in [(ready(), true), (CatalogueUsage::Unavailable, false)] {
        let details = removed(&result, usage);
        let file = detail_encoding::historical(&details["old"]).unwrap();
        assert_eq!(fields(&file.bytes), [proven; 3]);
    }
}

#[test]
fn current_and_removed_files_omit_their_lists_when_the_comparison_skipped_a_view() {
    for proven in [true, false] {
        let mut result = comparison();
        result.affected_complete = proven;
        let old = &removed(&result, ready())["old"];
        let file = detail_encoding::historical(old).unwrap();
        assert_eq!(fields(&file.bytes), [proven; 3]);

        let mut current = details(&result.after.catalogue().model);
        projection_workspace::apply(&mut current, &result).unwrap();
        let button = current.get_mut("button").unwrap();
        button.revision = Some(0);
        let file = detail_encoding::family(&[button], FamilyOutput::Build, &|_| {}).unwrap();
        assert_eq!(fields(&file.bytes), [proven; 3]);
    }
}
