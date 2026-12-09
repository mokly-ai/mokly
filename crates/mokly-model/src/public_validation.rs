//! Semantic validation of public identity and entry relationships after the version gate.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;

use crate::axes::{ColorScheme, Viewport};
use crate::paths::is_entry_path;
use crate::public_comparison;
use crate::public_index::CatalogueReadModel;
use crate::public_metadata::CatalogueEntry;
use crate::public_metadata::{CatalogueChanges, ChangeKind};
use crate::public_records::CatalogueVisual;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::removed_validation;
use crate::tree_validation;

pub(crate) fn invalid(message: ContractViolation) -> ReadError {
    ReadError::Contract {
        boundary: "catalogue index",
        message,
    }
}

pub(crate) fn hash(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c))
}

/// Report the existing placement error before decoding the required fields.
pub(crate) fn check_id_placement(value: &Value) -> Result<(), ReadError> {
    let records = |key| {
        value
            .get(key)
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
    };
    let visual_mismatch =
        records("screens")
            .chain(records("components"))
            .any(|record| match record.get("variantOf") {
                Some(Value::String(_)) => record.get("detailId").is_some_and(Value::is_string),
                None => record.is_object() && record.get("detailId").is_none(),
                _ => false,
            });
    let missing_id = records("pages")
        .chain(records("documents"))
        .chain(records("useCases"))
        .chain(records("removedEntries").filter_map(|record| record.get("entry")))
        .any(|record| record.is_object() && record.get("detailId").is_none());
    if visual_mismatch || missing_id {
        return Err(invalid(ContractViolation::DetailIdentity));
    }
    Ok(())
}

/// Check the identity, each current record and each relation between records. Each relation
/// check makes one lookup in a set or a map that is built once, so no check scans a whole record
/// list for each record.
pub(crate) fn validate(index: &CatalogueReadModel) -> Result<(), ReadError> {
    if !hash(&index.identity.id)
        || index.identity.title != "Mokly"
        || !hash(&index.deployment_id)
        || index.revision > 9_007_199_254_740_991
    {
        return Err(invalid(ContractViolation::Identity));
    }
    if index
        .live
        .as_ref()
        .is_some_and(|live| !hash(&live.generation))
    {
        return Err(invalid(ContractViolation::LiveGeneration));
    }
    let mut seen = BTreeSet::new();
    for (entry, _, id) in current_records(index) {
        metadata(entry)?;
        if let Some(id) = id {
            detail_id(id)?;
        }
        if matches!(
            entry.changes,
            CatalogueChanges::Ready {
                kind: ChangeKind::Removed,
                ..
            }
        ) {
            return Err(invalid(ContractViolation::CurrentRemoved));
        }
        if !seen.insert(entry.path.to_ascii_lowercase()) {
            return Err(invalid(ContractViolation::DuplicateCurrentPath));
        }
    }
    let screen_parents: BTreeSet<_> = index
        .screens
        .iter()
        .filter(|screen| screen.variant_of().is_none())
        .map(|screen| screen.fields().entry.path.as_str())
        .collect();
    let component_parents: BTreeSet<_> = index
        .components
        .iter()
        .filter(|component| component.variant_of().is_none())
        .map(|component| component.fields().entry.path.as_str())
        .collect();
    let mut flow_steps: BTreeMap<_, BTreeSet<_>> = BTreeMap::new();
    for flow in &index.use_cases {
        flow_steps
            .entry(flow.entry.path.as_str())
            .or_default()
            .extend(flow.steps.iter().map(|step| step.screen_path.as_str()));
    }
    let mut screen_flows: BTreeMap<_, BTreeSet<_>> = BTreeMap::new();
    for screen in &index.screens {
        let fields = screen.fields();
        screen_flows
            .entry(fields.entry.path.as_str())
            .or_default()
            .extend(fields.use_case_paths.iter().map(String::as_str));
    }
    for screen in &index.screens {
        let fields = screen.fields();
        visual(&fields.visual)?;
        if let Some(parent) = screen.variant_of()
            && (!screen_parents.contains(parent) || !variant_path(&fields.entry.path, parent))
        {
            return Err(invalid(ContractViolation::ScreenVariant));
        }
        for path in &fields.use_case_paths {
            if !flow_steps
                .get(path.as_str())
                .is_some_and(|steps| steps.contains(fields.entry.path.as_str()))
            {
                return Err(invalid(ContractViolation::FlowMembership));
            }
        }
    }
    for component in &index.components {
        let fields = component.fields();
        visual(&fields.visual)?;
        if let Some(parent) = component.variant_of() {
            if !component_parents.contains(parent) || !variant_path(&fields.entry.path, parent) {
                return Err(invalid(ContractViolation::ComponentVariant));
            }
        } else if !fields.supplied_slots.is_empty() {
            return Err(invalid(ContractViolation::ParentSlots));
        }
    }
    for flow in &index.use_cases {
        if flow.steps.iter().any(|step| {
            !screen_flows
                .get(step.screen_path.as_str())
                .is_some_and(|flows| flows.contains(flow.entry.path.as_str()))
        }) {
            return Err(invalid(ContractViolation::FlowStep));
        }
    }
    for document in &index.documents {
        schemes(&document.color_schemes)?;
    }
    public_comparison::validate(index)?;
    removed_validation::validate(index)?;
    tree_validation::validate(index)?;
    Ok(())
}

pub(crate) fn entries(index: &CatalogueReadModel) -> impl Iterator<Item = &CatalogueEntry> {
    current_records(index).map(|(entry, _, _)| entry)
}

pub(crate) fn current_records(
    index: &CatalogueReadModel,
) -> impl Iterator<Item = (&CatalogueEntry, Option<&str>, Option<&str>)> {
    index
        .screens
        .iter()
        .map(|entry| (&entry.fields().entry, entry.variant_of(), entry.detail_id()))
        .chain(
            index
                .components
                .iter()
                .map(|entry| (&entry.fields().entry, entry.variant_of(), entry.detail_id())),
        )
        .chain(
            index
                .pages
                .iter()
                .map(|entry| (&entry.entry, None, Some(entry.detail_id.as_str()))),
        )
        .chain(
            index
                .documents
                .iter()
                .map(|entry| (&entry.entry, None, Some(entry.detail_id.as_str()))),
        )
        .chain(
            index
                .use_cases
                .iter()
                .map(|entry| (&entry.entry, None, Some(entry.detail_id.as_str()))),
        )
}

pub(crate) fn detail_id(id: &str) -> Result<(), ReadError> {
    if !hash(id) {
        return Err(invalid(ContractViolation::DetailIdentity));
    }
    Ok(())
}

pub(crate) fn metadata(entry: &CatalogueEntry) -> Result<(), ReadError> {
    if !is_entry_path(&entry.path)
        || entry
            .previous_path
            .as_deref()
            .is_some_and(|path| !is_entry_path(path))
        || entry.title.is_empty()
        || entry.title.trim() != entry.title
    {
        return Err(invalid(ContractViolation::EntryMetadata));
    }
    if entry.details.source_path.is_empty()
        || entry.details.source_path.starts_with('/')
        || entry.details.source_path.contains(['\\', ':'])
        || entry
            .details
            .source_path
            .split('/')
            .any(|segment| matches!(segment, "" | "." | ".."))
    {
        return Err(invalid(ContractViolation::SourcePath));
    }
    let mut tags = BTreeSet::new();
    if entry.tags.iter().any(|tag| {
        !tags.insert(tag)
            || !tag.split('-').all(|part| {
                !part.is_empty()
                    && part
                        .bytes()
                        .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
            })
    }) {
        return Err(invalid(ContractViolation::Tags));
    }
    Ok(())
}

pub(crate) fn visual(visual: &CatalogueVisual) -> Result<(), ReadError> {
    schemes(&visual.color_schemes)?;
    let expected: Vec<_> = [Viewport::Mobile, Viewport::Desktop]
        .into_iter()
        .flat_map(|viewport| {
            visual
                .color_schemes
                .iter()
                .map(move |scheme| (viewport, *scheme))
        })
        .collect();
    if visual
        .views
        .iter()
        .map(|view| (view.viewport, view.color_scheme))
        .collect::<Vec<_>>()
        != expected
    {
        return Err(invalid(ContractViolation::Views));
    }
    Ok(())
}

fn schemes(schemes: &[ColorScheme]) -> Result<(), ReadError> {
    if schemes != [ColorScheme::Light] && schemes != [ColorScheme::Light, ColorScheme::Dark] {
        return Err(invalid(ContractViolation::ColorSchemes));
    }
    Ok(())
}

pub(crate) fn variant_path(path: &str, parent: &str) -> bool {
    path.strip_prefix(parent)
        .and_then(|suffix| suffix.strip_prefix('/'))
        .is_some_and(|slug| !slug.contains('/') && !slug.is_empty())
}

#[cfg(test)]
#[path = "_tests_/public_validation_tests.rs"]
mod public_validation_tests;
