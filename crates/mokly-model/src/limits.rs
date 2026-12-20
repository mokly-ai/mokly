//! Bounded JSON traversal and exact JSON Pointer construction.

use std::fmt;

use serde_json::Value;
use thiserror::Error;

use crate::fixed;
use crate::message_text::MessageText;

/// Maximum nesting depth for schemas and props.
pub const MAX_DEPTH: usize = 64;
/// Maximum visited values for schemas and props.
pub const MAX_NODES: usize = 10_000;

/// Plain-data rule violated by a value. The messages name the limits above.
#[derive(Clone, Debug, Eq, PartialEq, Error)]
pub enum DataViolation {
    /// Nested data exceeds the profile's depth.
    Depth,
    /// Data exceeds the profile's traversal budget.
    Nodes,
    /// An object declares a forbidden property name.
    ReservedKey,
}

impl DataViolation {
    /// The text of the violation, as `Display` writes it: Mokly's words are
    /// fixed, and each limit is input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Depth => MessageText::from(fixed!("exceeds "))
                .input(MAX_DEPTH)
                .fixed(fixed!(" nesting levels")),
            Self::Nodes => MessageText::from(fixed!("exceeds "))
                .input(MAX_NODES)
                .fixed(fixed!(" visited nodes")),
            Self::ReservedKey => MessageText::from(fixed!("reserved property name")),
        }
    }
}

/// Writes [`DataViolation::text`].
impl fmt::Display for DataViolation {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

/// Append an escaped JSON Pointer segment.
pub fn pointer(parent: &str, key: &str) -> String {
    format!("{parent}/{}", key.replace('~', "~0").replace('/', "~1"))
}

/// Find the first invalid data key or exceeded traversal limit.
/// Enable reserved-key checks for props; schema keyword placement is separate.
pub fn check(
    value: &Value,
    reserved_keys: bool,
) -> std::result::Result<(), (String, DataViolation)> {
    walk(value, &mut String::new(), 0, &mut 0, reserved_keys)
}

fn walk(
    value: &Value,
    path: &mut String,
    depth: usize,
    visited: &mut usize,
    reserved_keys: bool,
) -> std::result::Result<(), (String, DataViolation)> {
    if depth > MAX_DEPTH {
        return Err((path.clone(), DataViolation::Depth));
    }
    if *visited == MAX_NODES {
        return Err((path.clone(), DataViolation::Nodes));
    }
    *visited += 1;
    match value {
        Value::Object(object) => {
            for (key, value) in object {
                let length = path.len();
                path.push('/');
                path.push_str(&key.replace('~', "~0").replace('/', "~1"));
                if reserved_keys
                    && matches!(key.as_str(), "__proto__" | "constructor" | "prototype")
                {
                    return Err((path.clone(), DataViolation::ReservedKey));
                }
                walk(value, path, depth + 1, visited, reserved_keys)?;
                path.truncate(length);
            }
        }
        Value::Array(values) => {
            for (index, value) in values.iter().enumerate() {
                let length = path.len();
                path.push('/');
                path.push_str(&index.to_string());
                walk(value, path, depth + 1, visited, reserved_keys)?;
                path.truncate(length);
            }
        }
        _ => {}
    }
    Ok(())
}

#[cfg(test)]
#[path = "_tests_/limits_tests.rs"]
mod limits_tests;
