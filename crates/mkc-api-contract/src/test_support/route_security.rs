//! The security requirement of an operation, read from the JSON document.

#![expect(clippy::unwrap_used, reason = "a malformed document fails the test")]

use serde_json::Value;

/// Whether the JSON operation `contract` under `method` is a read that needs no session: a GET
/// whose security list is empty or holds an empty requirement.
pub fn anonymous(method: &str, contract: &Value) -> bool {
    method == "get"
        && contract["security"].as_array().is_some_and(|security| {
            security.is_empty()
                || security
                    .iter()
                    .any(|requirement| requirement.as_object().unwrap().is_empty())
        })
}
