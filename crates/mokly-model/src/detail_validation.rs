//! Structural detail rules and canonical decoding of recorded input props.

use crate::axes::EntryKind;
use crate::data::Props;
use crate::detail_fields::{HeadFields, MemberFields};
use crate::detail_member::validate_member;
use crate::diagnostic::{AuthoringKind, Context};
use crate::material;
use crate::member_controls::match_order;
use crate::prop_schema::PropSchema;
use crate::public_detail::EntryDetail;
use crate::public_validation::hash;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage::CatalogueUsage;
use crate::validation::PropValidator;
use crate::wire_decode;
use crate::wire_props::ComponentWireProps;

/// Check the head, the member fields and the recorded usage props of an in-memory detail.
pub(crate) fn validate(detail: &EntryDetail) -> Result<(), ReadError> {
    let validator = validate_head(&HeadFields::of_detail(detail))?;
    validate_member(&MemberFields::of_detail(detail), validator.as_ref())?;
    for view in &detail.views {
        if let CatalogueUsage::Ready { instances, .. } = &view.usage {
            for instance in instances {
                usage_props(&instance.props)?;
            }
        }
    }
    Ok(())
}

/// Check the fence, identity, usage rows and schema fields of a head once, and compile its
/// schema.
pub(crate) fn validate_head(head: &HeadFields<'_>) -> Result<Option<PropValidator>, ReadError> {
    let current = head.revision.is_some() && head.snapshot_id.is_none();
    let removed = head.revision.is_none() && head.snapshot_id.is_some();
    if !current && !removed {
        return Err(invalid(ContractViolation::DetailFence));
    }
    if !hash(&head.identity.id)
        || head.identity.title != "Mokly"
        || !hash(head.detail_id)
        || head.snapshot_id.is_some_and(|id| !hash(id))
        || head
            .revision
            .is_some_and(|revision| revision > 9_007_199_254_740_991)
    {
        return Err(invalid(ContractViolation::DetailIdentity));
    }
    let visual = matches!(head.kind, EntryKind::Screen | EntryKind::Component);
    if removed && visual && head.workspace && (head.used_by.is_none() || head.affected.is_none()) {
        return Err(invalid(ContractViolation::Workspace));
    }
    let mut rows = head
        .used_by
        .into_iter()
        .flatten()
        .chain(head.affected.into_iter().flatten());
    if rows.any(|row| !hash(&row.instance_key) || row.instances == 0 || row.views == 0) {
        return Err(invalid(ContractViolation::UsageRow));
    }
    schema(head, visual, removed)
}

/// Check the schema, the controls and the control order of a head. An in-memory current
/// component variant holds no schema and no order, and can hold its own controls.
fn schema(
    head: &HeadFields<'_>,
    visual: bool,
    removed: bool,
) -> Result<Option<PropValidator>, ReadError> {
    let has_schema = head.prop_schema.is_some();
    let needs_schema = head.kind == EntryKind::Screen || (visual && removed);
    let variant_controls = head.kind == EntryKind::Component && !removed && !has_schema;
    if (needs_schema && !has_schema)
        || (!visual && has_schema)
        || has_schema != head.control_order.is_some()
        || (has_schema != head.controls.is_some() && !variant_controls)
    {
        return Err(invalid(ContractViolation::ControlOrder));
    }
    if let (Some(controls), Some(order)) = (head.controls, head.control_order)
        && !match_order(controls, order)
    {
        return Err(invalid(ContractViolation::ControlOrder));
    }
    head.prop_schema
        .map(|schema| compile_schema(schema, &validation_context(head.path)))
        .transpose()
}

pub(crate) fn decode_props(props: &ComponentWireProps) -> Result<Props, ReadError> {
    match wire_decode::decode(props) {
        Ok(props) => Ok(props),
        Err(_) => Err(invalid(ContractViolation::WireProps)),
    }
}

/// Decode the props of a usage record.
pub(crate) fn usage_props(props: &ComponentWireProps) -> Result<Props, ReadError> {
    match wire_decode::decode(props) {
        Ok(props) => Ok(props),
        Err(_) => Err(invalid(ContractViolation::UsageProps)),
    }
}

/// Decode the props of a usage record and compute their digest.
pub(crate) fn keyed_usage_props(props: &ComponentWireProps) -> Result<(Props, String), ReadError> {
    match material::decode_keyed(props) {
        Ok(keyed) => Ok(keyed),
        Err(_) => Err(invalid(ContractViolation::UsageProps)),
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

pub(crate) fn invalid(message: ContractViolation) -> ReadError {
    ReadError::Contract {
        boundary: "entry detail",
        message,
    }
}
