//! Decode a JSON request and retain the ID even when the request type is invalid.

use serde::Deserialize;
use serde::de::IgnoredAny;

/// The actions that a host request can carry in this milestone.
#[derive(Debug, Eq, PartialEq)]
pub(super) enum Action {
    /// Interrupt the current serve retry delay, if there is one.
    StartServe,
    /// Answer with invalid-request for a missing or non-string type.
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

#[derive(Deserialize)]
struct Envelope {
    id: String,
    #[serde(rename = "type")]
    kind: Option<Kind>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Kind {
    Text(String),
    Other(IgnoredAny),
}

impl Request {
    /// Read one complete line. Ignore lines without a string ID.
    pub(super) fn parse(line: &[u8]) -> Option<Self> {
        let line = str::from_utf8(line).ok()?;
        if !line.trim_ascii_start().starts_with('{') {
            return None;
        }
        let envelope: Envelope = serde_json::from_str(line).ok()?;
        let action = match envelope.kind {
            Some(Kind::Text(kind)) if kind == "start-serve" => Action::StartServe,
            Some(Kind::Text(_)) => Action::Unknown,
            Some(Kind::Other(_)) | None => Action::Invalid,
        };
        Some(Self {
            id: envelope.id,
            action,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/requests_tests.rs"]
mod requests_tests;
