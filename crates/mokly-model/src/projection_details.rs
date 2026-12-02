//! Allowlisted detail projection for current and removed catalogue entries.

use std::collections::BTreeMap;

use crate::catalogue::{CatalogueModel, EntryContent, ModelEntry};
use crate::projection::{ViewKey, key_index, related_docs};
use crate::public_detail::{DetailEntry, DetailMetadata, DetailView, DocumentKey, EntryDetail};
use crate::public_index::CatalogueReadModel;
use crate::usage::CatalogueUsage;
use crate::{versions, wire_props};

/// Project every current detail before render usage arrives.
pub fn pending_details(
    model: &CatalogueModel,
    index: &CatalogueReadModel,
    keys: &[ViewKey],
) -> BTreeMap<String, EntryDetail> {
    let by_path = key_index(keys);
    model
        .entries
        .iter()
        .map(|entry| {
            let metadata = &entry.metadata;
            (
                metadata.path.clone(),
                detail(
                    entry,
                    index,
                    by_path
                        .get(metadata.path.as_str())
                        .map_or(&[], Vec::as_slice),
                    None,
                    related_docs(model, &metadata.related_docs, str::to_owned),
                ),
            )
        })
        .collect()
}

/// Project a removed entry from its base model and the retained snapshot metadata.
pub fn historical_detail(
    entry: &ModelEntry,
    index: &CatalogueReadModel,
    keys: &[&ViewKey],
    snapshot_id: &str,
    related_docs: Vec<String>,
) -> EntryDetail {
    detail(entry, index, keys, Some(snapshot_id), related_docs)
}

fn detail(
    entry: &ModelEntry,
    index: &CatalogueReadModel,
    keys: &[&ViewKey],
    snapshot_id: Option<&str>,
    related_docs: Vec<String>,
) -> EntryDetail {
    let mut views: Vec<_> = keys
        .iter()
        .filter_map(|key| {
            key.viewport.map(|viewport| DetailView {
                viewport,
                color_scheme: key.color_scheme,
                document_key: key.key.clone(),
                usage: CatalogueUsage::Pending,
                state: None,
                ignored_ids: None,
                resource_evidence: None,
                same_document: None,
            })
        })
        .collect();
    views.sort_by_key(|view| (view.viewport, view.color_scheme));

    let mut detail = EntryDetail {
        schema_version: versions::ENTRY_DETAIL,
        identity: index.identity.clone(),
        detail_id: String::new(),
        revision: snapshot_id.is_none().then_some(index.revision),
        entry: DetailEntry {
            path: entry.metadata.path.clone(),
            kind: entry.content.kind(),
            snapshot_id: snapshot_id.map(str::to_owned),
        },
        details: DetailMetadata {
            description: entry.metadata.description.clone(),
            rationale: entry.metadata.rationale.clone(),
            related_docs,
        },
        views,
        reasons: None,
        before: None,
        props: None,
        prop_schema: None,
        controls: None,
        control_order: None,
        document_key: None,
        document_keys: None,
        resource_evidence: None,
        workspace: None,
    };
    match &entry.content {
        EntryContent::Screen { visual, .. } | EntryContent::Component { visual, .. } => {
            detail.props = Some(wire_props::encode(&visual.props));
            if snapshot_id.is_some()
                || entry.metadata.variant_of.is_none()
                || matches!(entry.content, EntryContent::Screen { .. })
            {
                detail.prop_schema = Some(visual.prop_schema.clone());
                detail.controls = Some(visual.controls.clone());
                detail.control_order = Some(visual.control_order.clone());
            }
        }
        EntryContent::Page => {
            detail.document_key = keys.first().map(|key| key.key.clone());
        }
        EntryContent::Document { .. } => {
            let mut documents: Vec<_> = keys
                .iter()
                .map(|key| DocumentKey {
                    color_scheme: key.color_scheme,
                    document_key: key.key.clone(),
                })
                .collect();
            documents.sort_by_key(|document| document.color_scheme);
            detail.document_keys = Some(documents);
        }
        EntryContent::UseCase { .. } => {}
    }
    detail
}
