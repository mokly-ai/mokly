//! Allowlisted current catalogue projection for Serve and static output.
//! Entry, metadata, content, and visual fields are copied by name.

use std::collections::BTreeMap;

use crate::axes::{ColorScheme, Viewport};
use crate::catalogue::{CatalogueModel, EntryContent};
use crate::material::catalogue_key;
use crate::nullable::Nullable;
use crate::public_index::{CatalogueReadModel, LiveGeneration};
use crate::public_metadata::{CatalogueIdentity, ChangesStatus};
use crate::public_records::*;
use crate::public_validation::current_records;
use crate::{projection_records, projection_tree, versions};

pub use crate::projection_details::{historical_detail, pending_details};

/// Document inputs known before the first render.
#[derive(Clone, Debug)]
pub struct ViewKey {
    /// Complete entry path.
    pub path: String,
    /// Absent for a page or Markdown document.
    pub viewport: Option<Viewport>,
    /// Effective document scheme.
    pub color_scheme: ColorScheme,
    /// Document node input hash.
    pub key: String,
}

/// One publication's identity and availability.
pub struct Publication {
    /// Repository-relative configuration path.
    pub config_path: String,
    /// Process or static deployment identity.
    pub deployment_id: String,
    /// One publication counter.
    pub revision: u64,
    /// Configured comparison ref.
    pub base: Option<String>,
    /// Availability without invented change evidence.
    pub changes_status: ChangesStatus,
    /// Present only in local Serve.
    pub live_generation: Option<String>,
}

/// Replace discovered document source paths with `mock:` references in authored order.
/// Map resolved catalogue paths before writing references; keep unmatched labels unchanged.
pub fn related_docs(
    model: &CatalogueModel,
    labels: &[String],
    map_path: impl Fn(&str) -> String,
) -> Vec<String> {
    labels
        .iter()
        .map(|label| {
            model
                .entries
                .iter()
                .find(|entry| {
                    matches!(entry.content, EntryContent::Document { .. })
                        && entry.metadata.source.path == *label
                })
                .map_or_else(
                    || label.clone(),
                    |entry| format!("mock:{}", map_path(&entry.metadata.path)),
                )
        })
        .collect()
}

/// Project a validated model without private source or render evidence.
/// The writer assigns each file owner's ID after it encodes the file.
pub fn index(model: &CatalogueModel, keys: &[ViewKey], state: &Publication) -> CatalogueReadModel {
    let by_path = key_index(keys);
    let mut result = CatalogueReadModel {
        schema_version: versions::CATALOGUE_INDEX,
        identity: CatalogueIdentity {
            id: catalogue_key(&state.config_path),
            title: "Mokly".into(),
        },
        deployment_id: state.deployment_id.clone(),
        revision: state.revision,
        base: state.base.clone(),
        base_commit: None,
        live: state
            .live_generation
            .as_ref()
            .map(|generation| LiveGeneration {
                generation: generation.clone(),
            }),
        changes_status: state.changes_status,
        comparison_url: Nullable(None),
        tree: projection_tree::build(model),
        tree_order: model
            .folders
            .iter()
            .find(|folder| folder.path.is_empty())
            .and_then(|folder| folder.order.clone()),
        screens: Vec::new(),
        components: Vec::new(),
        pages: Vec::new(),
        documents: Vec::new(),
        use_cases: Vec::new(),
        removed_entries: Vec::new(),
    };
    for entry in &model.entries {
        let common = projection_records::metadata(entry, state.changes_status);
        let entry_keys = by_path
            .get(entry.metadata.path.as_str())
            .map(Vec::as_slice)
            .unwrap_or_default();
        match &entry.content {
            EntryContent::Screen {
                visual,
                address,
                use_case_paths,
            } => {
                let fields = CatalogueScreenFields {
                    kind: CatalogueScreenKind::Value,
                    entry: common,
                    visual: projection_records::visual(visual, entry_keys, state.changes_status),
                    address: address.clone(),
                    use_case_paths: use_case_paths.clone(),
                };
                result.screens.push(match &entry.metadata.variant_of {
                    Some(parent) => CatalogueScreen::Variant(CatalogueScreenVariant {
                        fields,
                        variant_of: parent.clone(),
                    }),
                    None => CatalogueScreen::Parent(CatalogueScreenParent {
                        fields,
                        detail_id: String::new(),
                    }),
                });
            }
            EntryContent::Component {
                visual,
                slots,
                supplied_slots,
                story,
                ..
            } => {
                let fields = CatalogueComponentFields {
                    kind: CatalogueComponentKind::Value,
                    entry: common,
                    visual: projection_records::visual(visual, entry_keys, state.changes_status),
                    slots: slots.clone(),
                    supplied_slots: supplied_slots.clone(),
                    story: story.clone(),
                    comparison: projection_records::comparison(state.changes_status),
                };
                result.components.push(match &entry.metadata.variant_of {
                    Some(parent) => CatalogueComponent::Variant(CatalogueComponentVariant {
                        fields,
                        variant_of: parent.clone(),
                    }),
                    None => CatalogueComponent::Parent(CatalogueComponentParent {
                        fields,
                        detail_id: String::new(),
                    }),
                });
            }
            EntryContent::Page => result.pages.push(CataloguePage {
                kind: CataloguePageKind::Value,
                entry: common,
                detail_id: String::new(),
            }),
            EntryContent::Document { color_schemes, .. } => {
                result.documents.push(CatalogueDocument {
                    kind: CatalogueDocumentKind::Value,
                    entry: common,
                    detail_id: String::new(),
                    color_schemes: color_schemes.clone(),
                })
            }
            EntryContent::UseCase { steps } => result.use_cases.push(CatalogueUseCase {
                kind: CatalogueUseCaseKind::Value,
                entry: common,
                detail_id: String::new(),
                steps: steps.clone(),
            }),
        }
    }
    result
}

/// Parent and authored variant paths of each current family, in file order.
pub fn families(index: &CatalogueReadModel) -> BTreeMap<&str, Vec<&str>> {
    let mut families = BTreeMap::<_, Vec<_>>::new();
    for (entry, parent, _) in current_records(index) {
        let path = entry.path.as_str();
        let members = families.entry(parent.unwrap_or(path)).or_default();
        if parent.is_none() {
            members.insert(0, path);
        } else {
            members.push(path);
        }
    }
    families
}

/// Copy family content ids to current parent and standalone records.
pub fn set_detail_ids(index: &mut CatalogueReadModel, ids: &BTreeMap<String, String>) {
    for (path, detail_id) in family_records(index) {
        if let Some(id) = ids.get(path) {
            detail_id.clone_from(id);
        }
    }
}

/// Copy one content id to its current family record.
pub fn set_detail_id(index: &mut CatalogueReadModel, path: &str, detail_id: &str) {
    if let Some((_, slot)) = family_records(index).find(|(entry_path, _)| *entry_path == path) {
        detail_id.clone_into(slot);
    }
}

fn family_records(index: &mut CatalogueReadModel) -> impl Iterator<Item = (&str, &mut String)> {
    index
        .screens
        .iter_mut()
        .filter_map(|entry| match entry {
            CatalogueScreen::Parent(parent) => {
                Some((parent.fields.entry.path.as_str(), &mut parent.detail_id))
            }
            CatalogueScreen::Variant(_) => None,
        })
        .chain(index.components.iter_mut().filter_map(|entry| match entry {
            CatalogueComponent::Parent(parent) => {
                Some((parent.fields.entry.path.as_str(), &mut parent.detail_id))
            }
            CatalogueComponent::Variant(_) => None,
        }))
        .chain(
            index
                .pages
                .iter_mut()
                .map(|entry| (entry.entry.path.as_str(), &mut entry.detail_id)),
        )
        .chain(
            index
                .documents
                .iter_mut()
                .map(|entry| (entry.entry.path.as_str(), &mut entry.detail_id)),
        )
        .chain(
            index
                .use_cases
                .iter_mut()
                .map(|entry| (entry.entry.path.as_str(), &mut entry.detail_id)),
        )
}

pub(crate) fn key_index(keys: &[ViewKey]) -> BTreeMap<&str, Vec<&ViewKey>> {
    let mut result: BTreeMap<&str, Vec<&ViewKey>> = BTreeMap::new();
    for key in keys {
        result.entry(&key.path).or_default().push(key);
    }
    result
}

#[cfg(test)]
#[path = "_tests_/projection_related_docs_tests.rs"]
mod projection_related_docs_tests;
