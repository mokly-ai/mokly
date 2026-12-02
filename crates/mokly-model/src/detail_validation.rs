//! Structural detail rules and canonical decoding of recorded input props.

use std::collections::BTreeSet;

use crate::axes::{ColorScheme, EntryKind};
use crate::canonical::compare_utf16;
use crate::data::Props;
use crate::diagnostic::{AuthoringKind, Context};
use crate::paths::is_entry_path;
use crate::prop_schema::PropSchema;
use crate::public_detail::EntryDetail;
use crate::public_validation::hash;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::review_order::reason_key;
use crate::usage::CatalogueUsage;
use crate::validation::PropValidator;
use crate::wire_decode;
use crate::wire_props::ComponentWireProps;

pub(crate) fn validate(detail: &EntryDetail) -> Result<(), ReadError> {
    let validator = validate_head(detail)?;
    validate_member(detail, validator.as_ref())
}

pub(crate) fn validate_head(detail: &EntryDetail) -> Result<Option<PropValidator>, ReadError> {
    let current = detail.revision.is_some() && detail.entry.snapshot_id.is_none();
    let removed = detail.revision.is_none() && detail.entry.snapshot_id.is_some();
    if !current && !removed {
        return Err(invalid(ContractViolation::DetailFence));
    }
    if !hash(&detail.identity.id)
        || detail.identity.title != "Mokly"
        || !hash(&detail.detail_id)
        || detail
            .entry
            .snapshot_id
            .as_deref()
            .is_some_and(|id| !hash(id))
        || detail
            .revision
            .is_some_and(|revision| revision > 9_007_199_254_740_991)
    {
        return Err(invalid(ContractViolation::DetailIdentity));
    }
    let visual = matches!(detail.entry.kind, EntryKind::Screen | EntryKind::Component);
    if removed
        && visual
        && let Some(workspace) = detail.workspace.as_ref()
        && (workspace.used_by.is_none() || workspace.affected.is_none())
    {
        return Err(invalid(ContractViolation::Workspace));
    }
    if let Some(workspace) = &detail.workspace {
        let mut rows = workspace
            .used_by
            .iter()
            .flatten()
            .chain(workspace.affected.iter().flatten());
        if rows.any(|row| !hash(&row.instance_key) || row.instances == 0 || row.views == 0) {
            return Err(invalid(ContractViolation::UsageRow));
        }
    }
    schema(detail, visual, removed)
}

pub(crate) fn validate_member(
    detail: &EntryDetail,
    validator: Option<&PropValidator>,
) -> Result<(), ReadError> {
    if !is_entry_path(&detail.entry.path) {
        return Err(invalid(ContractViolation::DetailPath));
    }
    if detail.reasons.as_ref().is_some_and(|reasons| {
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
    let visual = matches!(detail.entry.kind, EntryKind::Screen | EntryKind::Component);
    if !visual && (!detail.views.is_empty() || detail.workspace.is_some()) {
        return Err(invalid(ContractViolation::DetailKind));
    }
    if visual != detail.props.is_some() {
        return Err(invalid(ContractViolation::WireProps));
    }
    if let Some(props) = &detail.props {
        let props = decode_props(props)?;
        if let Some(validator) = validator
            && !accepts(validator, &props, &validation_context(&detail.entry.path))
        {
            return Err(invalid(ContractViolation::PropsSchema));
        }
    }
    document_keys(detail)?;
    if detail.entry.kind != EntryKind::Page && detail.resource_evidence.is_some() {
        return Err(invalid(ContractViolation::DetailEvidence));
    }
    comparison(detail, detail.revision.is_some() && visual)?;
    for view in &detail.views {
        if let CatalogueUsage::Ready { instances, .. } = &view.usage {
            for instance in instances {
                if wire_decode::decode(&instance.props).is_err() {
                    return Err(invalid(ContractViolation::UsageProps));
                }
            }
        }
    }
    for change in detail
        .workspace
        .iter()
        .flat_map(|workspace| &workspace.input_changes)
    {
        if wire_decode::decode(&change.before).is_err()
            || wire_decode::decode(&change.after).is_err()
        {
            return Err(invalid(ContractViolation::UsageProps));
        }
    }
    Ok(())
}

fn schema(
    detail: &EntryDetail,
    visual: bool,
    removed: bool,
) -> Result<Option<PropValidator>, ReadError> {
    let has_schema = detail.prop_schema.is_some();
    let needs_schema = detail.entry.kind == EntryKind::Screen || (visual && removed);
    if (needs_schema && !has_schema)
        || (!visual && has_schema)
        || has_schema != detail.control_order.is_some()
        || has_schema != detail.controls.is_some()
    {
        return Err(invalid(ContractViolation::ControlOrder));
    }
    if let (Some(controls), Some(order)) = (&detail.controls, &detail.control_order)
        && (order.len() != controls.len()
            || order.iter().collect::<BTreeSet<_>>().len() != order.len()
            || order.iter().any(|key| !controls.contains_key(key)))
    {
        return Err(invalid(ContractViolation::ControlOrder));
    }
    detail
        .prop_schema
        .as_ref()
        .map(|schema| compile_schema(schema, &validation_context(&detail.entry.path)))
        .transpose()
}

fn document_keys(detail: &EntryDetail) -> Result<(), ReadError> {
    if detail.views.iter().any(|view| !hash(&view.document_key)) {
        return Err(invalid(ContractViolation::Views));
    }
    if (detail.entry.kind == EntryKind::Page) != detail.document_key.is_some()
        || detail.document_key.as_deref().is_some_and(|key| !hash(key))
    {
        return Err(invalid(ContractViolation::PageDocumentKey));
    }
    if (detail.entry.kind == EntryKind::Document) != detail.document_keys.is_some() {
        return Err(invalid(ContractViolation::DocumentKeys));
    }
    if let Some(keys) = &detail.document_keys {
        let schemes: Vec<_> = keys.iter().map(|key| key.color_scheme).collect();
        if (schemes != [ColorScheme::Light] && schemes != [ColorScheme::Light, ColorScheme::Dark])
            || keys.iter().any(|key| !hash(&key.document_key))
        {
            return Err(invalid(ContractViolation::DocumentKeys));
        }
    }
    Ok(())
}

pub(crate) fn decode_props(props: &ComponentWireProps) -> Result<Props, ReadError> {
    match wire_decode::decode(props) {
        Ok(props) => Ok(props),
        Err(_) => Err(invalid(ContractViolation::WireProps)),
    }
}

pub(crate) fn validation_context(path: &str) -> Context {
    Context {
        entry: path.into(),
        variant: None,
        kind: AuthoringKind::JavaScript,
    }
}

pub(crate) fn compile_schema(
    schema: &PropSchema,
    context: &Context,
) -> Result<PropValidator, ReadError> {
    #[cfg(test)]
    SCHEMA_COMPILATIONS.with(|count| count.set(count.get() + 1));
    let Ok(schema) = serde_json::to_value(schema) else {
        return Err(invalid(ContractViolation::Schema));
    };
    match PropValidator::compile(&schema, context) {
        Ok(validator) => Ok(validator),
        Err(_) => Err(invalid(ContractViolation::Schema)),
    }
}

#[cfg(test)]
thread_local! {
    static SCHEMA_COMPILATIONS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

#[cfg(test)]
pub(crate) fn schema_compilations() -> usize {
    SCHEMA_COMPILATIONS.with(std::cell::Cell::get)
}

pub(crate) fn accepts(validator: &PropValidator, props: &Props, context: &Context) -> bool {
    serde_json::to_value(props).is_ok_and(|value| validator.validate(&value, context).is_ok())
}

/// View states and ignore ids travel with view evidence; `before` names a current visual entry's base side.
fn comparison(detail: &EntryDetail, current_visual: bool) -> Result<(), ReadError> {
    let views = detail.views.iter().all(|view| {
        let ready = view.resource_evidence.is_some();
        view.state.is_some() == ready
            && view.ignored_ids.as_ref().is_none_or(|ids| {
                ids.iter().all(|id| ignore_id(id))
                    && ids
                        .windows(2)
                        .all(|pair| compare_utf16(&pair[0], &pair[1]).is_lt())
            })
            && view.ignored_ids.is_some() == ready
    });
    let before = detail.before.as_ref().is_none_or(|before| {
        current_visual
            && is_entry_path(&before.path)
            && before
                .props
                .as_ref()
                .is_none_or(|props| wire_decode::decode(props).is_ok())
            && (detail.entry.kind == EntryKind::Component || before.supplied_slots.is_none())
    });
    if views && before {
        Ok(())
    } else {
        Err(invalid(ContractViolation::DetailComparison))
    }
}

pub(crate) fn invalid(message: ContractViolation) -> ReadError {
    ReadError::Contract {
        boundary: "entry detail",
        message,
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
