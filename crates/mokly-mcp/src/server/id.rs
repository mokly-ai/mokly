//! The ID of a JSON-RPC request.

use serde::Serialize;
use serde_json::{Number, Value};

/// The ID of a request: a number or a string. An answer repeats it.
#[derive(Clone, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(untagged)]
pub(super) enum RequestId {
    /// A number ID.
    Number(Number),
    /// A string ID.
    Text(String),
}

impl RequestId {
    /// The ID that a JSON value gives, when the value is a number or a string.
    pub(super) fn read(value: &Value) -> Option<Self> {
        match value {
            Value::Number(number) => Some(Self::Number(number.clone())),
            Value::String(text) => Some(Self::Text(text.clone())),
            _ => None,
        }
    }
}
