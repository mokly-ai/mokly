//! Decode the request ID first so a type decoding error still gets an answer.

use serde::Deserialize;
use serde::de::IgnoredAny;

/// The actions that a host request can carry in this milestone.
#[derive(Debug, Eq, PartialEq)]
pub(super) enum Action {
    /// Interrupt the current serve retry delay, if there is one.
    StartServe,
    /// Answer with invalid-request for a missing, non-string, or unreadable type.
    Invalid,
    /// Answer with unknown-request for an unsupported type string.
    Unknown,
}

/// One request with a readable ID.
#[derive(Debug, Eq, PartialEq)]
pub(super) struct Request {
    /// The opaque string chosen by the program.
    pub(super) id: String,
    /// The action to take after reading the request.
    pub(super) action: Action,
}

/// Decode the string ID and skip the other fields.
#[derive(Deserialize)]
struct RequestId {
    /// The ID to echo in the answer.
    id: String,
}

/// Decode the type after the ID is available.
#[derive(Deserialize)]
struct RequestType {
    /// The type field, when present and non-null.
    #[serde(rename = "type")]
    kind: Option<Kind>,
}

/// Distinguish type strings from other JSON values.
#[derive(Deserialize)]
#[serde(untagged)]
enum Kind {
    /// A type name to classify.
    Text(String),
    /// A non-string type value.
    Other(IgnoredAny),
}

impl Request {
    /// Read one complete line. Ignore lines without a string ID.
    pub(super) fn parse(line: &[u8]) -> Option<Self> {
        let line = str::from_utf8(line).ok()?;
        if !line.trim_ascii_start().starts_with('{') {
            return None;
        }
        let RequestId { id } = serde_json::from_str(line).ok()?;
        let kind = serde_json::from_str::<RequestType>(line)
            .ok()
            .and_then(|request| request.kind);
        let action = match kind {
            Some(Kind::Text(kind)) if kind == "start-serve" => Action::StartServe,
            Some(Kind::Text(_)) => Action::Unknown,
            Some(Kind::Other(_)) | None => Action::Invalid,
        };
        Some(Self { id, action })
    }
}

#[cfg(test)]
#[path = "_tests_/requests_tests.rs"]
mod requests_tests;
