//! Bounded decoding of canonical wire props, including negative zero.

use std::collections::BTreeMap;

use serde_json::Number;
use thiserror::Error;

use crate::canonical::compare_utf16;
use crate::data::{DataValue, Props};
use crate::limits;
use crate::wire_props::{ComponentWireProps, ComponentWireValue};

/// A malformed tagged prop value.
#[derive(Clone, Debug, Error)]
pub enum WireError {
    /// Number is non-finite or not in the canonical shortest spelling.
    #[error("[mokly-model/wire] invalid canonical number at {path}")]
    Number {
        /// Exact JSON Pointer.
        path: String,
    },
    /// Object tuple keys repeat or are not UTF-16 ordered.
    #[error("[mokly-model/wire] unordered or duplicate object key at {path}")]
    Keys {
        /// Exact JSON Pointer.
        path: String,
    },
    /// Plain-data depth, visit, or reserved-key contract failed.
    #[error("[mokly-model/wire] {message} at {path}")]
    Data {
        /// Exact JSON Pointer.
        path: String,
        /// Typed plain-data validation failure.
        message: DataViolation,
    },
}

/// Plain-data rule violated by a tagged value, with the messages of the
/// plain-data limits.
pub use crate::limits::DataViolation;

/// One step of the JSON Pointer of a value, kept raw until an error needs the text.
enum PathSegment<'a> {
    Key(&'a str),
    Index(usize),
}

/// Decode wire props, enforcing canonical number and object spellings.
pub fn decode(props: &ComponentWireProps) -> Result<Props, WireError> {
    let mut visited = 1;
    let mut path = Vec::new();
    let mut decoded = BTreeMap::new();
    for (key, value) in props {
        path.push(PathSegment::Key(key));
        key_allowed(key, &path)?;
        let value = decode_value(value, &mut path, 1, &mut visited)?;
        path.pop();
        decoded.insert(key.clone(), value);
    }
    Ok(decoded)
}

fn key_allowed(key: &str, path: &[PathSegment<'_>]) -> Result<(), WireError> {
    if matches!(key, "__proto__" | "constructor" | "prototype") {
        Err(WireError::Data {
            path: pointer(path),
            message: DataViolation::ReservedKey,
        })
    } else {
        Ok(())
    }
}

fn decode_value<'a>(
    value: &'a ComponentWireValue,
    path: &mut Vec<PathSegment<'a>>,
    depth: usize,
    visited: &mut usize,
) -> Result<DataValue, WireError> {
    if depth > limits::MAX_DEPTH {
        return Err(WireError::Data {
            path: pointer(path),
            message: DataViolation::Depth,
        });
    }
    if *visited == limits::MAX_NODES {
        return Err(WireError::Data {
            path: pointer(path),
            message: DataViolation::Nodes,
        });
    }
    *visited += 1;
    match value {
        ComponentWireValue::Null(_) => Ok(DataValue::Null),
        ComponentWireValue::Boolean(_, value) => Ok(DataValue::Boolean(*value)),
        ComponentWireValue::String(_, value) => Ok(DataValue::String(value.clone())),
        ComponentWireValue::Number(_, text) => {
            let number = match text.parse::<f64>() {
                Ok(number) if number.is_finite() => number,
                _ => {
                    return Err(WireError::Number {
                        path: pointer(path),
                    });
                }
            };
            let mut buffer = ryu_js::Buffer::new();
            let canonical = if number == 0.0 && number.is_sign_negative() {
                "-0"
            } else {
                buffer.format(number)
            };
            if text != canonical {
                return Err(WireError::Number {
                    path: pointer(path),
                });
            }
            if text != "-0"
                && number.abs() <= 9_007_199_254_740_991.0
                && let Ok(integer) = text.parse::<i64>()
            {
                return Ok(DataValue::Number(Number::from(integer)));
            }
            match Number::from_f64(number) {
                Some(number) => Ok(DataValue::Number(number)),
                None => Err(WireError::Number {
                    path: pointer(path),
                }),
            }
        }
        ComponentWireValue::Array(_, values) => {
            let mut result = Vec::with_capacity(values.len());
            for (index, value) in values.iter().enumerate() {
                path.push(PathSegment::Index(index));
                result.push(decode_value(value, path, depth + 1, visited)?);
                path.pop();
            }
            Ok(DataValue::Array(result))
        }
        ComponentWireValue::Object(_, values) => {
            let mut previous: Option<&str> = None;
            let mut result = BTreeMap::new();
            for (key, value) in values {
                path.push(PathSegment::Key(key));
                key_allowed(key, path)?;
                if previous.is_some_and(|previous| !compare_utf16(previous, key).is_lt()) {
                    return Err(WireError::Keys {
                        path: pointer(path),
                    });
                }
                previous = Some(key);
                let value = decode_value(value, path, depth + 1, visited)?;
                path.pop();
                result.insert(key.clone(), value);
            }
            Ok(DataValue::Object(result))
        }
    }
}

fn pointer(path: &[PathSegment<'_>]) -> String {
    path.iter()
        .fold(String::new(), |parent, segment| match segment {
            PathSegment::Key(key) => limits::pointer(&parent, key),
            PathSegment::Index(index) => limits::pointer(&parent, &index.to_string()),
        })
}

#[cfg(test)]
#[path = "_tests_/wire_props_tests.rs"]
mod wire_props_tests;
