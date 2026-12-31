//! Project proven Changes onto public records without exposing private catalogue fields.

use std::collections::BTreeMap;

use mokly_graph::types::{DocumentPlan, RenderGeneration};
use mokly_model::axes::EntryKind;
use mokly_model::projection::{self, Publication, ViewKey};
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::public_metadata::{
    CatalogueChanges, CatalogueEntry, ChangesStatus, ComparisonSelection,
};
use mokly_model::public_records::{
    CatalogueComponent, CatalogueScreen, CatalogueVisual, RemovedCatalogueComponent,
    RemovedCatalogueRecord, RemovedCatalogueScreen,
};
use mokly_model::review_affected::ReviewSide;

use crate::comparison_types::{ComparisonResult, EntryClassification};
use crate::projection_changes::{Changes, EntryKey};

/// Apply retained entry and view classifications to a current index.
/// Keep deployment, revision, and live fences; the caller sets the URL after capture.
/// The index must come from the same retained after catalogue state, and it needs
/// classifications for every published record and view.
/// Apply before adding removed records; the caller installs those with the generation URL.
pub fn apply(index: &mut CatalogueReadModel, result: &ComparisonResult) {
    apply_side(index, result, ReviewSide::After);
}

/// Give each record of `index` the classification of its own side and kind.
pub(crate) fn apply_side(
    index: &mut CatalogueReadModel,
    result: &ComparisonResult,
    side: ReviewSide,
) {
    index.changes_status = ChangesStatus::Ready;
    index.base = Some(result.snapshot.base_ref.clone());
    index.base_commit = Some(result.review.base_commit.clone());
    let changes = Changes::new(result);
    let change = |kind, path: &str| changes.get(EntryKey { side, path }, kind);
    for entry in &mut index.screens {
        let entry = entry.fields_mut();
        if let Some(change) = change(EntryKind::Screen, &entry.entry.path) {
            metadata(&mut entry.entry, (side, change), &changes);
            visual(&mut entry.visual, change);
        }
    }
    for entry in &mut index.components {
        let entry = entry.fields_mut();
        if let Some(change) = change(EntryKind::Component, &entry.entry.path) {
            metadata(&mut entry.entry, (side, change), &changes);
            visual(&mut entry.visual, change);
            entry.comparison = ComparisonSelection::Ready {
                kind: changes.comparison_kind(side, change),
                eligible: entry.has_eligible_comparison_view(),
            };
        }
    }
    for (kind, metadata) in index
        .pages
        .iter_mut()
        .map(|entry| (EntryKind::Page, &mut entry.entry))
        .chain(
            index
                .documents
                .iter_mut()
                .map(|entry| (EntryKind::Document, &mut entry.entry)),
        )
        .chain(
            index
                .use_cases
                .iter_mut()
                .map(|entry| (EntryKind::UseCase, &mut entry.entry)),
        )
    {
        if let Some(change) = change(kind, &metadata.path) {
            self::metadata(metadata, (side, change), &changes);
        }
    }
}

fn metadata(
    entry: &mut CatalogueEntry,
    (side, change): (ReviewSide, &EntryClassification),
    changes: &Changes<'_>,
) {
    entry.previous_path = change.previous_path.clone();
    entry.changes = CatalogueChanges::Ready {
        kind: changes.kind(side, change),
        included: change.included,
    };
}

fn visual(visual: &mut CatalogueVisual, change: &EntryClassification) {
    for view in &mut visual.views {
        if let Some(document) = change.documents.iter().find(|document| {
            document.key.viewport == Some(view.viewport)
                && document.key.color_scheme == view.color_scheme
        }) {
            let kind = Changes::view_kind(document.state);
            view.comparison = ComparisonSelection::Ready {
                kind,
                eligible: kind.view_comparison_eligible(change.kind, Some(view.viewport)),
            };
        }
    }
}

/// Project the pinned base catalogue, including its selected removed records.
/// The index is intermediate: publish only those records, which alone have a classification.
pub fn base_index(result: &ComparisonResult, state: &Publication) -> CatalogueReadModel {
    let mut index = projection::index(
        &result.before.catalogue().model,
        &keys(result.before.as_ref()),
        state,
    );
    apply_side(&mut index, result, ReviewSide::Before);
    index
}

/// Read document keys without rendering or retaining any document bytes.
pub fn keys(generation: &dyn RenderGeneration) -> Vec<ViewKey> {
    let entries = &generation.catalogue().model.entries;
    generation
        .plans()
        .values()
        .map(|plan| view_key(&entries[plan.entry].metadata.path, plan))
        .collect()
}

pub(crate) fn view_key(path: &str, plan: &DocumentPlan) -> ViewKey {
    ViewKey {
        path: path.to_owned(),
        viewport: plan.viewport,
        color_scheme: plan.color_scheme,
        key: plan.key.0.clone(),
    }
}

/// Project previewable base records as candidates for historical publication.
pub fn records(index: CatalogueReadModel) -> BTreeMap<String, RemovedCatalogueRecord> {
    index
        .screens
        .into_iter()
        .map(|entry| {
            RemovedCatalogueRecord::Screen(match entry {
                CatalogueScreen::Parent(parent) => RemovedCatalogueScreen {
                    fields: parent.fields.historical(),
                    detail_id: parent.detail_id,
                    variant_of: None,
                },
                CatalogueScreen::Variant(variant) => RemovedCatalogueScreen {
                    fields: variant.fields.historical(),
                    detail_id: String::new(),
                    variant_of: Some(variant.variant_of),
                },
            })
        })
        .chain(index.components.into_iter().map(|entry| {
            RemovedCatalogueRecord::Component(match entry {
                CatalogueComponent::Parent(parent) => RemovedCatalogueComponent {
                    fields: parent.fields.historical(),
                    detail_id: parent.detail_id,
                    variant_of: None,
                },
                CatalogueComponent::Variant(variant) => RemovedCatalogueComponent {
                    fields: variant.fields.historical(),
                    detail_id: String::new(),
                    variant_of: Some(variant.variant_of),
                },
            })
        }))
        .chain(index.pages.into_iter().map(RemovedCatalogueRecord::Page))
        .chain(
            index
                .documents
                .into_iter()
                .map(RemovedCatalogueRecord::Document),
        )
        .map(|entry| (entry.path().to_owned(), entry))
        .collect()
}

/// Construct the historical index fence used before the generation hash is fixed.
pub fn publication(config_path: String, base: &str) -> Publication {
    Publication {
        config_path,
        deployment_id: "0".repeat(64),
        revision: 0,
        base: Some(base.into()),
        changes_status: ChangesStatus::Ready,
        live_generation: None,
    }
}
