//! Convert a template value to the plain data accepted by a component.

use minijinja::value::{Enumerator, ValueKind};
use minijinja::{Error, ErrorKind, State, Value};
use mokly_model::data::{DataValue, Props, round_unsafe_integer};
use mokly_model::limits::MAX_DEPTH;
use serde_json::Number;

use crate::context::is_absent;

pub(crate) fn data_value(state: &State<'_, '_>, value: &Value) -> Result<DataValue, Error> {
    convert(state, value, 0)
}

fn convert(state: &State<'_, '_>, value: &Value, depth: usize) -> Result<DataValue, Error> {
    state.consume_fuel(1)?;
    if depth > MAX_DEPTH {
        return Err(Error::new(
            ErrorKind::NonPrimitive,
            "value path exceeds the prop depth limit",
        ));
    }
    match value.kind() {
        ValueKind::None => Ok(DataValue::Null),
        ValueKind::Bool => Ok(DataValue::Boolean(value.is_true())),
        ValueKind::Number => Ok(DataValue::Number(number(value)?)),
        ValueKind::String => Ok(DataValue::String(copy_string(state, value)?)),
        ValueKind::Seq | ValueKind::Iterable if !is_absent(value) => {
            let mut items = Vec::new();
            for item in value.try_iter()?.checked() {
                items.push(convert(state, &item?, depth + 1)?);
            }
            Ok(DataValue::Array(items))
        }
        ValueKind::Map => Ok(DataValue::Object(object(state, value, depth)?)),
        ValueKind::Undefined => Err(Error::new(
            ErrorKind::UndefinedError,
            "value path is undefined",
        )),
        _ => Err(no_json_value()),
    }
}

fn object(state: &State<'_, '_>, value: &Value, depth: usize) -> Result<Props, Error> {
    // In the pinned MiniJinja version, macros and loop objects use fixed
    // metadata fields. JSON maps and namespaces enumerate their actual keys.
    let object = value.as_object().ok_or_else(no_json_value)?;
    if matches!(
        object.enumerate(),
        Enumerator::Str(_) | Enumerator::NonEnumerable
    ) {
        return Err(no_json_value());
    }
    let mut props = Props::new();
    for key in value.try_iter()?.checked() {
        let key = key?;
        let item = value.get_item(&key)?;
        // A map built in a template can explicitly store an absent value.
        if !is_absent(&item) {
            props.insert(copy_string(state, &key)?, convert(state, &item, depth + 1)?);
        }
    }
    Ok(props)
}

fn copy_string(state: &State<'_, '_>, value: &Value) -> Result<String, Error> {
    let text = value.as_str().ok_or_else(no_json_value)?;
    state.consume_fuel(text.len().div_ceil(64) as u64)?;
    Ok(text.to_owned())
}

fn number(value: &Value) -> Result<Number, Error> {
    if value.is_integer() {
        if let Ok(integer) = u64::try_from(value.clone()) {
            return Ok(round_unsafe_integer(Number::from(integer)));
        }
        if let Ok(integer) = i64::try_from(value.clone()) {
            return Ok(round_unsafe_integer(Number::from(integer)));
        }
    }
    Number::from_f64(f64::try_from(value.clone())?).ok_or_else(no_json_value)
}

fn no_json_value() -> Error {
    Error::new(
        ErrorKind::NonPrimitive,
        "value path must contain plain JSON data",
    )
}
