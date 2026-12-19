//! Encode scalar values for their HTML output context.

use std::borrow::Cow;

use html5gum::{Token, Tokenizer};
use minijinja::value::{StringInput, ValueKind};
use minijinja::{Error, ErrorKind, Output, State, Value, escape_formatter, filters};
use mokly_model::data::number_text;
use serde_json::Number;

use crate::context::is_absent;

#[cfg(test)]
#[path = "_tests_/attribute_format_tests.rs"]
mod attribute_format_tests;

pub(crate) fn format(out: &mut Output, state: &mut State, value: &Value) -> Result<(), Error> {
    if let Some(value) = format_for(state, value, Context::Text)? {
        escape_formatter(out, state, &value)?;
    }
    Ok(())
}

pub(crate) fn text_value(state: &mut State, value: &Value) -> Result<String, Error> {
    let Some(value) = scalar(value)? else {
        return Ok(String::new());
    };
    StringInput::new(state, &value)?;
    Ok(filters::escape(state, &value)?
        .as_str()
        .unwrap_or_default()
        .to_owned())
}

pub(crate) fn raw_text(state: &mut State, value: &Value) -> Result<Value, Error> {
    encoded_value(state, value, Context::RawText)
}

pub(crate) fn attribute_text(state: &mut State, value: &Value) -> Result<Value, Error> {
    encoded_value(state, value, Context::Attribute)
}

/// The name comes from the authored attribute. The value is always escaped as quoted data.
pub(crate) fn attribute(state: &mut State, name: &str, value: &Value) -> Result<Value, Error> {
    if value.is_undefined() {
        // MiniJinja permits the empty result of an inline if with no else.
        StringInput::new(state, value)?;
        return Ok(Value::from(""));
    }
    let text = if value.kind() == ValueKind::Bool {
        value.is_true().then(|| Value::from(""))
    } else {
        format_for(state, value, Context::Attribute)?
    };
    Ok(text.map_or_else(
        || Value::from(""),
        |text| Value::from_safe_string(format!("{name}=\"{text}\"")),
    ))
}

enum Context {
    Text,
    Attribute,
    RawText,
}

fn encoded_value(state: &mut State, value: &Value, context: Context) -> Result<Value, Error> {
    Ok(format_for(state, value, context)?.unwrap_or_else(|| Value::from("")))
}

fn format_for(state: &mut State, value: &Value, context: Context) -> Result<Option<Value>, Error> {
    let Some(value) = scalar(value)? else {
        return Ok(None);
    };
    let value = match context {
        Context::Text => value,
        Context::Attribute => {
            if value.is_undefined() {
                StringInput::new(state, &value)?;
            }
            if let Some(text) = value.as_str() {
                // Escaping can allocate before the VM can charge for the result.
                state.consume_fuel(text.len().div_ceil(64) as u64)?;
            }
            if value.is_safe() {
                let text = value.as_str().unwrap_or_default();
                Value::from_safe_string(text.replace('"', "&quot;").replace('\'', "&#x27;"))
            } else {
                let escaped = filters::escape(state, &value)?;
                match escaped.as_str() {
                    Some(text) if text.contains('\r') => {
                        Value::from_safe_string(text.replace('\r', "&#13;"))
                    }
                    _ => escaped,
                }
            }
        }
        Context::RawText => {
            let input = StringInput::new(state, &value)?;
            let text = input.as_str();
            state.consume_fuel(text.len().div_ceil(64) as u64)?;
            let plain = if value.is_safe() && text.contains('&') {
                Cow::Owned(decode_references(text))
            } else {
                Cow::Borrowed(text)
            };
            Value::from_safe_string(escape_raw_text(&plain))
        }
    };
    Ok(Some(value))
}

pub(crate) fn escape_raw_text(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

/// Decode references as text without treating safe markup as HTML tags.
pub(crate) fn decode_references(text: &str) -> String {
    let mut tokens = Tokenizer::new(text);
    tokens.set_state(html5gum::State::RcData);
    let mut plain = Vec::with_capacity(text.len());
    for token in tokens {
        if let Ok(Token::String(text)) = token {
            plain.extend_from_slice(&text);
        }
    }
    String::from_utf8_lossy(&plain).into_owned()
}

fn scalar(value: &Value) -> Result<Option<Value>, Error> {
    if value.is_none() || is_absent(value) {
        return Ok(None);
    }
    let value = match value.kind() {
        ValueKind::Bool => Value::from(if value.is_true() { "true" } else { "false" }),
        ValueKind::Number => {
            let number = Number::from_f64(f64::try_from(value.clone())?).ok_or_else(|| {
                Error::new(
                    ErrorKind::NonPrimitive,
                    "only finite numbers can be printed",
                )
            })?;
            Value::from(number_text(&number))
        }
        ValueKind::Seq | ValueKind::Map | ValueKind::Iterable => {
            return Err(Error::new(
                ErrorKind::NonPrimitive,
                "an expression that prints a value must produce a scalar",
            ));
        }
        _ => value.clone(),
    };
    Ok(Some(value))
}
