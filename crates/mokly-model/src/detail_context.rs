//! Context-aware current detail fences, exact view membership, and usage checks.

use std::collections::BTreeMap;

use crate::axes::EntryKind;
use crate::detail_index::{self, Record};
use crate::detail_validation;
use crate::family_validation::FamilyValidation;
use crate::public_detail::EntryDetail;
use crate::public_index::CatalogueReadModel;
use crate::public_metadata::{CatalogueChanges, ChangeKind, ComparisonSelection};
use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError};
use crate::usage_context;
use crate::usage_schemas::UsageSchemas;

/// Decode and validate a current family detail file against the installed index.
/// Historical callers supply their base-side component schemas to `usage_context`.
pub fn read(
    text: &str,
    index: &CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
) -> Result<Vec<EntryDetail>, ReadError> {
    let family = readers::detail(text)?;
    let schemas = UsageSchemas::new(&index.components, details);
    FamilyValidation::with_schemas(index, schemas).validate_family(&family)?;
    Ok(family)
}

/// Validate the current fence, kind, view order, evidence readiness, and usage.
pub fn validate(
    detail: &EntryDetail,
    index: &CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
) -> Result<(), ReadError> {
    detail_validation::validate(detail)?;
    validate_with(
        detail,
        index,
        &mut UsageSchemas::new(&index.components, details),
    )
}

/// Validate a decoded detail against its index and publication-local schemas.
pub fn validate_with(
    detail: &EntryDetail,
    index: &CatalogueReadModel,
    schemas: &mut UsageSchemas<'_>,
) -> Result<(), ReadError> {
    validate_fence(detail, index)?;
    let kind = detail.entry.kind;
    let record = detail_index::find(index, kind, &detail.entry.path)
        .ok_or_else(|| invalid(ContractViolation::DetailKind))?;
    let detail_id = match record.variant_of {
        Some(parent) => detail_index::find(index, kind, parent).and_then(|record| record.detail_id),
        None => record.detail_id,
    };
    validate_record(detail, &record, detail_id, schemas)
}

pub(crate) fn validate_fence(
    detail: &EntryDetail,
    index: &CatalogueReadModel,
) -> Result<(), ReadError> {
    if detail.identity.id != index.identity.id
        || detail.identity.title != index.identity.title
        || detail.revision != Some(index.revision)
        || detail.entry.snapshot_id.is_some()
    {
        return Err(invalid(ContractViolation::DetailFence));
    }
    Ok(())
}

pub(crate) fn validate_record(
    detail: &EntryDetail,
    record: &Record<'_>,
    detail_id: Option<&str>,
    schemas: &mut UsageSchemas<'_>,
) -> Result<(), ReadError> {
    let entry = record.entry;
    let visual = record.visual;
    let component_parent = record
        .variant_of
        .filter(|_| record.kind == EntryKind::Component);
    if detail_id != Some(detail.detail_id.as_str()) {
        return Err(invalid(ContractViolation::DetailFence));
    }
    if let Some(workspace) = detail.workspace.as_ref() {
        if component_parent.is_some() {
            if workspace.used_by.is_some() || workspace.affected.is_some() {
                return Err(invalid(ContractViolation::Workspace));
            }
        } else if workspace.used_by.is_none() || workspace.affected.is_none() {
            return Err(invalid(ContractViolation::Workspace));
        }
    }
    if detail.reasons.is_some()
        != matches!(
            entry.changes,
            CatalogueChanges::Ready { included: true, .. }
        )
    {
        return Err(invalid(ContractViolation::DetailReasonsPresence));
    }
    if detail.before.is_some()
        != (visual.is_some()
            && matches!(entry.changes, CatalogueChanges::Ready { kind, .. } if kind != ChangeKind::Added))
    {
        return Err(invalid(ContractViolation::DetailComparison));
    }
    if let Some(visual) = visual {
        if detail.prop_schema.is_some() == component_parent.is_some() {
            return Err(invalid(ContractViolation::ControlOrder));
        }
        if let Some(parent) = component_parent {
            let props = detail
                .props
                .as_ref()
                .ok_or_else(|| invalid(ContractViolation::WireProps))?;
            schemas.validate(parent, &detail_validation::decode_props(props)?)?;
        }
        if visual.views.len() != detail.views.len() {
            return Err(invalid(ContractViolation::Views));
        }
        for (view, expected) in detail.views.iter().zip(&visual.views) {
            if view.viewport != expected.viewport || view.color_scheme != expected.color_scheme {
                return Err(invalid(ContractViolation::Views));
            }
            if view.resource_evidence.is_some()
                != matches!(expected.comparison, ComparisonSelection::Ready { .. })
            {
                return Err(invalid(ContractViolation::DetailEvidence));
            }
            usage_context::validate_with(&view.usage, detail.entry.kind, schemas)?;
        }
    }
    if let Some(keys) = &detail.document_keys
        && let Some(schemes) = record.color_schemes
        && keys
            .iter()
            .map(|key| key.color_scheme)
            .ne(schemes.iter().copied())
    {
        return Err(invalid(ContractViolation::DocumentKeys));
    }
    Ok(())
}

pub(crate) fn invalid(message: ContractViolation) -> ReadError {
    ReadError::Contract {
        boundary: "entry detail",
        message,
    }
}

#[cfg(test)]
#[path = "_tests_/detail_context_tests.rs"]
mod detail_context_tests;

#[cfg(test)]
#[path = "_tests_/detail_reason_presence_tests.rs"]
mod detail_reason_presence_tests;
