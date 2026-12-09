//! Context-aware current detail fences, exact view membership, and usage checks.

use std::collections::BTreeMap;

use crate::axes::EntryKind;
use crate::detail_fields::MemberFields;
use crate::detail_index::{self, Record};
use crate::detail_read::DetailFileRead;
use crate::detail_validation;
use crate::family_validation::FamilyValidation;
use crate::member_controls::MemberControls;
use crate::public_detail::EntryDetail;
use crate::public_index::CatalogueReadModel;
use crate::public_metadata::{
    CatalogueChanges, CatalogueIdentity, ChangeKind, ComparisonSelection,
};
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
) -> Result<DetailFileRead, ReadError> {
    let family = readers::detail(text)?;
    let schemas = UsageSchemas::new(&index.components, details);
    FamilyValidation::with_schemas(index, schemas).validate_family(&family)?;
    Ok(family)
}

/// Validate the current fence, kind, view order, evidence readiness, own controls, and usage.
pub fn validate(
    detail: &EntryDetail,
    index: &CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
) -> Result<(), ReadError> {
    detail_validation::validate(detail)?;
    validate_own_controls(detail, index, details)?;
    validate_with(
        detail,
        index,
        &mut UsageSchemas::new(&index.components, details),
    )
}

/// Check the own controls of an in-memory component variant, which holds no control order,
/// against the control order of its parent, as the readers check them in a family file.
fn validate_own_controls(
    detail: &EntryDetail,
    index: &CatalogueReadModel,
    details: &BTreeMap<String, EntryDetail>,
) -> Result<(), ReadError> {
    if detail.prop_schema.is_some() || detail.controls.is_none() {
        return Ok(());
    }
    let parent = detail_index::find(index, detail.entry.kind, &detail.entry.path)
        .and_then(|record| record.variant_of)
        .and_then(|path| details.get(path));
    match MemberControls::of_detail(detail, parent) {
        Some(member) if member.match_order() => Ok(()),
        _ => Err(invalid(ContractViolation::ControlOrder)),
    }
}

/// Validate a decoded detail against its index and publication-local schemas.
pub fn validate_with(
    detail: &EntryDetail,
    index: &CatalogueReadModel,
    schemas: &mut UsageSchemas<'_>,
) -> Result<(), ReadError> {
    validate_fence(
        &detail.identity,
        detail.revision,
        detail.entry.snapshot_id.as_deref(),
        index,
    )?;
    let kind = detail.entry.kind;
    let record = detail_index::find(index, kind, &detail.entry.path)
        .ok_or_else(|| invalid(ContractViolation::DetailKind))?;
    let detail_id = match record.variant_of {
        Some(parent) => detail_index::find(index, kind, parent).and_then(|record| record.detail_id),
        None => record.detail_id,
    };
    validate_member_record(
        &MemberFields::of_detail(detail),
        &record,
        detail_id,
        schemas,
    )?;
    if record.visual.is_some() {
        for view in &detail.views {
            usage_context::validate_with(&view.usage, kind, schemas)?;
        }
    }
    Ok(())
}

/// Require the identity and revision of the installed index, and no snapshot identity.
pub(crate) fn validate_fence(
    identity: &CatalogueIdentity,
    revision: Option<u64>,
    snapshot_id: Option<&str>,
    index: &CatalogueReadModel,
) -> Result<(), ReadError> {
    if identity.id != index.identity.id
        || identity.title != index.identity.title
        || revision != Some(index.revision)
        || snapshot_id.is_some()
    {
        return Err(invalid(ContractViolation::DetailFence));
    }
    Ok(())
}

/// Check one entry against its index record: the detail id, the usage list placement, the
/// reasons, the base address, the schema owner, a component variant's props, and the views.
pub(crate) fn validate_member_record(
    member: &MemberFields<'_>,
    record: &Record<'_>,
    detail_id: Option<&str>,
    schemas: &mut UsageSchemas<'_>,
) -> Result<(), ReadError> {
    let entry = record.entry;
    let component_parent = record
        .variant_of
        .filter(|_| record.kind == EntryKind::Component);
    if detail_id != Some(member.detail_id) {
        return Err(invalid(ContractViolation::DetailFence));
    }
    if let Some(workspace) = member.workspace.as_ref() {
        if component_parent.is_some() {
            if workspace.used_by || workspace.affected {
                return Err(invalid(ContractViolation::Workspace));
            }
        } else if !workspace.used_by || !workspace.affected {
            return Err(invalid(ContractViolation::Workspace));
        }
    }
    if member.reasons.is_some()
        != matches!(
            entry.changes,
            CatalogueChanges::Ready { included: true, .. }
        )
    {
        return Err(invalid(ContractViolation::DetailReasonsPresence));
    }
    if member.before.is_some()
        != (record.visual.is_some()
            && matches!(entry.changes, CatalogueChanges::Ready { kind, .. } if kind != ChangeKind::Added))
    {
        return Err(invalid(ContractViolation::DetailComparison));
    }
    if let Some(visual) = record.visual {
        if member.has_schema == component_parent.is_some() {
            return Err(invalid(ContractViolation::ControlOrder));
        }
        if let Some(parent) = component_parent {
            let props = member
                .props
                .ok_or_else(|| invalid(ContractViolation::WireProps))?;
            schemas.validate_member(parent, &detail_validation::decode_props(props)?)?;
        }
        if visual.views.len() != member.views.len() {
            return Err(invalid(ContractViolation::Views));
        }
        for (view, expected) in member.views.iter().zip(&visual.views) {
            if view.viewport != expected.viewport || view.color_scheme != expected.color_scheme {
                return Err(invalid(ContractViolation::Views));
            }
            if view.resource_evidence.is_some()
                != matches!(expected.comparison, ComparisonSelection::Ready { .. })
            {
                return Err(invalid(ContractViolation::DetailEvidence));
            }
        }
    }
    if let Some(keys) = member.document_keys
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
