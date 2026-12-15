//! Structural rules of one entry, shared by in-memory details and read files.

use crate::axes::{ColorScheme, EntryKind};
use crate::canonical::compare_utf16;
use crate::detail_fields::MemberFields;
use crate::detail_validation::{accepts, decode_props, invalid, validation_context};
use crate::paths::is_entry_path;
use crate::public_validation::hash;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::review_order::reason_key;
use crate::validation::PropValidator;
use crate::wire_decode;

/// Check one entry's path, reasons, kind, props, document keys, evidence, comparison fields
/// and input changes. A validator checks the props of an entry that owns the head schema.
pub(crate) fn validate_member(
    member: &MemberFields<'_>,
    validator: Option<&PropValidator>,
) -> Result<(), ReadError> {
    if !is_entry_path(member.path) {
        return Err(invalid(ContractViolation::DetailPath));
    }
    if member.reasons.is_some_and(|reasons| {
        reasons.windows(2).any(|pair| {
            let (left_kind, left_target) = reason_key(&pair[0]);
            let (right_kind, right_target) = reason_key(&pair[1]);
            !left_kind
                .cmp(right_kind)
                .then_with(|| compare_utf16(left_target, right_target))
                .is_lt()
        })
    }) {
        return Err(invalid(ContractViolation::DetailReasons));
    }
    let visual = matches!(member.kind, EntryKind::Screen | EntryKind::Component);
    if !visual && (!member.views.is_empty() || member.workspace.is_some()) {
        return Err(invalid(ContractViolation::DetailKind));
    }
    if visual != member.props.is_some() {
        return Err(invalid(ContractViolation::WireProps));
    }
    if let Some(props) = member.props {
        let props = decode_props(props)?;
        if let Some(validator) = validator
            && !accepts(validator, &props, &validation_context(member.path))
        {
            return Err(invalid(ContractViolation::PropsSchema));
        }
    }
    document_keys(member)?;
    if member.kind != EntryKind::Page && member.resource_evidence.is_some() {
        return Err(invalid(ContractViolation::DetailEvidence));
    }
    comparison(member, member.current && visual)?;
    for change in member
        .workspace
        .iter()
        .flat_map(|workspace| workspace.input_changes)
    {
        if wire_decode::decode(&change.before).is_err()
            || wire_decode::decode(&change.after).is_err()
        {
            return Err(invalid(ContractViolation::UsageProps));
        }
    }
    Ok(())
}

fn document_keys(member: &MemberFields<'_>) -> Result<(), ReadError> {
    if member.views.iter().any(|view| !hash(view.document_key)) {
        return Err(invalid(ContractViolation::Views));
    }
    if (member.kind == EntryKind::Page) != member.document_key.is_some()
        || member.document_key.is_some_and(|key| !hash(key))
    {
        return Err(invalid(ContractViolation::PageDocumentKey));
    }
    if (member.kind == EntryKind::Document) != member.document_keys.is_some() {
        return Err(invalid(ContractViolation::DocumentKeys));
    }
    if let Some(keys) = member.document_keys {
        let schemes: Vec<_> = keys.iter().map(|key| key.color_scheme).collect();
        if (schemes != [ColorScheme::Light] && schemes != [ColorScheme::Light, ColorScheme::Dark])
            || keys.iter().any(|key| !hash(&key.document_key))
        {
            return Err(invalid(ContractViolation::DocumentKeys));
        }
    }
    Ok(())
}

/// View states and ignore ids travel with view evidence; `before` names a current visual entry's base side.
fn comparison(member: &MemberFields<'_>, current_visual: bool) -> Result<(), ReadError> {
    let views = member.views.iter().all(|view| {
        let ready = view.resource_evidence.is_some();
        view.state.is_some() == ready
            && view.ignored_ids.is_none_or(|ids| {
                ids.iter().all(|id| ignore_id(id))
                    && ids
                        .windows(2)
                        .all(|pair| compare_utf16(&pair[0], &pair[1]).is_lt())
            })
            && view.ignored_ids.is_some() == ready
    });
    let before = member.before.is_none_or(|before| {
        current_visual
            && is_entry_path(&before.path)
            && before
                .props
                .as_ref()
                .is_none_or(|props| wire_decode::decode(props).is_ok())
            && (member.kind == EntryKind::Component || before.supplied_slots.is_none())
    });
    if views && before {
        Ok(())
    } else {
        Err(invalid(ContractViolation::DetailComparison))
    }
}

fn ignore_id(value: &str) -> bool {
    !value.is_empty()
        && value.split('-').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
        })
}
