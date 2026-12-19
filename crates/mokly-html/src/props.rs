//! Shared scalar coercion and validation for component props.

use std::iter;

use mokly_model::data::{DataValue, Props, number_text, round_unsafe_integer};
use mokly_model::diagnostic::{AuthoringKind, Context};
use mokly_model::prop_schema::{JsonType, Primitive, PropSchema, Types};
use mokly_model::validation::{PropValidator, accepts};

use crate::error::{HtmlError, Result};

/// Coerce one literal component attribute in schema member order.
pub fn coerce(schema: &PropSchema, text: &str) -> Option<DataValue> {
    if let Some(choices) = &schema.enumeration {
        return choice(choices.iter(), text);
    }
    if let Some(value) = &schema.constant {
        return choice(iter::once(value), text);
    }
    if let Some(choices) = &schema.one_of {
        return choice(choices.iter().map(|member| &member.value), text);
    }
    if let Some(members) = &schema.any_of {
        return members
            .iter()
            .find_map(|member| coerce(member, text).filter(|value| accepts(schema, value)));
    }
    match &schema.types {
        Some(Types::Single(kind)) => scalar(kind, text).filter(|value| accepts(schema, value)),
        Some(Types::Union(kinds)) => kinds
            .iter()
            .find_map(|kind| scalar(kind, text).filter(|value| accepts(schema, value))),
        None => None,
    }
}

fn scalar(kind: &JsonType, text: &str) -> Option<DataValue> {
    match kind {
        JsonType::String => Some(DataValue::String(text.into())),
        JsonType::Boolean => match text {
            "" | "true" => Some(DataValue::Boolean(true)),
            "false" => Some(DataValue::Boolean(false)),
            _ => None,
        },
        JsonType::Null if text == "null" => Some(DataValue::Null),
        JsonType::Number | JsonType::Integer => {
            let value = serde_json::from_str::<serde_json::Number>(text).ok()?;
            if matches!(kind, JsonType::Integer)
                && !value.as_f64().is_some_and(|number| number.fract() == 0.0)
            {
                return None;
            }
            Some(DataValue::Number(round_unsafe_integer(value)))
        }
        _ => None,
    }
}

fn choice<'a>(choices: impl Iterator<Item = &'a Primitive>, text: &str) -> Option<DataValue> {
    let mut found = choices.filter_map(|primitive| {
        let value = match primitive {
            Primitive::Null => DataValue::Null,
            Primitive::String(value) => DataValue::String(value.clone()),
            Primitive::Number(value) => DataValue::Number(round_unsafe_integer(value.clone())),
            Primitive::Boolean(value) => DataValue::Boolean(*value),
        };
        (display(&value) == text).then_some(value)
    });
    let value = found.next()?;
    found.next().is_none().then_some(value)
}

/// Render a scalar without HTML escaping; the tree serializer escapes once.
pub fn display(value: &DataValue) -> String {
    match value {
        DataValue::Null => "null".into(),
        DataValue::Boolean(value) => value.to_string(),
        DataValue::String(value) => value.clone(),
        DataValue::Number(value) => number_text(value),
        _ => String::new(),
    }
}

/// Validate complete invocation props with the shared bounded validator.
pub fn validate(schema: &PropSchema, props: &Props, entry: &str) -> Result<()> {
    validate_for(schema, props, entry, AuthoringKind::Html)
}

pub(crate) fn validate_for(
    schema: &PropSchema,
    props: &Props,
    entry: &str,
    kind: AuthoringKind,
) -> Result<()> {
    let context = Context {
        entry: entry.into(),
        variant: None,
        kind,
    };
    let schema = serde_json::to_value(schema)
        .expect("prop schemas contain only JSON values and string property names");
    let validator = match PropValidator::compile(&schema, &context) {
        Ok(value) => value,
        Err(source) => return Err(HtmlError::Props { source }),
    };
    validate_prepared_for(&validator, props, entry, kind)
}

pub(crate) fn validate_prepared_for(
    validator: &PropValidator,
    props: &Props,
    entry: &str,
    kind: AuthoringKind,
) -> Result<()> {
    let context = Context {
        entry: entry.into(),
        variant: None,
        kind,
    };
    let props = serde_json::to_value(props).expect("props contain only JSON data and string keys");
    match validator.validate(&props, &context) {
        Ok(()) => Ok(()),
        Err(source) => Err(HtmlError::Props { source }),
    }
}

/// Map an HTML attribute name into its camelCase prop key.
pub fn camel_case(name: &str) -> String {
    let mut uppercase = false;
    let mut result = String::new();
    for character in name.chars() {
        if character == '-' {
            uppercase = true;
        } else if uppercase {
            result.extend(character.to_uppercase());
            uppercase = false;
        } else {
            result.push(character);
        }
    }
    result
}
