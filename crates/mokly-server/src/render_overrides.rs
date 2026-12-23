//! Controlled prop overrides of the rendered entry and of the instances inside its view.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::controls::{ComponentControl, ControlInput};
use mokly_model::data::DataValue;
use mokly_model::instance_edits::{InstanceEdit, InstanceEdits};
use mokly_model::member_controls::MemberControls;
use mokly_model::prop_schema::{JsonType, PropSchema, Types};
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::validation::accepts;
use serde::Deserialize;

use crate::render_request::Rejection;

/// A JSON value or removal of an optional controlled prop.
#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase", deny_unknown_fields)]
pub enum Override {
    /// Set an ordinary JSON value.
    Set {
        /// Data validated against the entry's schema.
        value: DataValue,
    },
    /// Remove an optional controlled prop.
    Unset {},
}

/// The edits of one component instance. The view gives the instance's other props.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct InstanceOverrides {
    /// Current path of the instance's component.
    pub component_path: String,
    /// Controlled top-level edits.
    pub overrides: BTreeMap<String, Override>,
}

/// Accept overrides that name controls and keep each value in its schema and control.
/// The edit has no component path, because the caller owns the target.
pub(crate) fn accept(
    overrides: &BTreeMap<String, Override>,
    schema: &PropSchema,
    controls: &BTreeMap<String, ComponentControl>,
) -> Result<InstanceEdit, Rejection> {
    let mut edit = InstanceEdit::default();
    for (name, value) in overrides {
        let control = controls.get(name).ok_or(Rejection::InvalidInput)?;
        match value {
            Override::Set { value } => {
                if !controlled(&control.input, value) {
                    return Err(Rejection::InvalidInput);
                }
                edit.set.insert(name.clone(), value.clone());
            }
            Override::Unset {} => {
                if schema
                    .required
                    .as_ref()
                    .is_some_and(|required| required.contains(name))
                {
                    return Err(Rejection::InvalidInput);
                }
                edit.unset.insert(name.clone());
            }
        }
    }
    Ok(edit)
}

/// Accept the edits of instances against the installed schema of each component. A prop
/// schema holds no rule across props, so each accepted value stays valid beside the
/// props that the view gives the instance.
pub(crate) fn instances(
    requested: &BTreeMap<String, InstanceOverrides>,
    index: &CatalogueReadModel,
    details: &BTreeMap<String, Arc<EntryDetail>>,
) -> Result<InstanceEdits, Rejection> {
    requested
        .iter()
        .map(|(key, requested)| {
            let path = &requested.component_path;
            if !instance_key(key)
                || !index
                    .components
                    .iter()
                    .any(|entry| &entry.fields().entry.path == path && entry.variant_of().is_none())
            {
                return Err(Rejection::InvalidInput);
            }
            let detail = details.get(path).ok_or(Rejection::InvalidInput)?;
            let MemberControls {
                prop_schema: schema,
                controls,
                ..
            } = MemberControls::of_detail(detail, None).ok_or(Rejection::InvalidInput)?;
            let edit = accept(&requested.overrides, schema, controls)?;
            let valid = edit.set.iter().all(|(name, value)| {
                schema
                    .properties
                    .as_ref()
                    .and_then(|properties| properties.get(name))
                    .is_some_and(|property| accepts(property, value))
            });
            if !valid {
                return Err(Rejection::InvalidInput);
            }
            Ok((
                key.clone(),
                InstanceEdit {
                    component_path: path.clone(),
                    ..edit
                },
            ))
        })
        .collect()
}

fn instance_key(key: &str) -> bool {
    key.len() == 64 && key.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn controlled(control: &ControlInput, value: &DataValue) -> bool {
    match (control, value) {
        (ControlInput::Text { max_length }, DataValue::String(text)) => max_length
            .as_ref()
            .and_then(|number| number.as_u64())
            .is_none_or(|maximum| text.chars().count() as u64 <= maximum),
        (ControlInput::Boolean, DataValue::Boolean(_)) => true,
        (
            ControlInput::Number {
                minimum,
                maximum,
                step,
            },
            DataValue::Number(_),
        ) => accepts(
            &PropSchema {
                types: Some(Types::Single(JsonType::Number)),
                minimum: minimum.clone(),
                maximum: maximum.clone(),
                multiple_of: step.clone(),
                ..Default::default()
            },
            value,
        ),
        (ControlInput::Select { options }, _) => accepts(
            &PropSchema {
                enumeration: Some(options.iter().map(|option| option.value.clone()).collect()),
                ..Default::default()
            },
            value,
        ),
        _ => false,
    }
}

#[cfg(test)]
#[path = "_tests_/render_overrides_tests.rs"]
mod render_overrides_tests;
