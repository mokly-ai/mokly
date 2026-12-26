//! Operation inventory, security and reason coverage for the complete document.

#![allow(clippy::unwrap_used)]

use std::collections::BTreeSet;

use serde_json::{Value, json};

use crate::error::ApiError;
use crate::operation::Operation;
use crate::test_support::response_validation::{document, validator_at};
use crate::test_support::route_security::{anonymous, anonymous_write};

use super::enum_values::enum_values;

#[test]
fn every_operation_appears_once_and_has_matching_security_and_reasons() {
    let document = document();
    let mut seen = BTreeSet::new();
    let catalog: BTreeSet<_> = ApiError::reason_catalogs()
        .into_iter()
        .flatten()
        .map(|definition| definition.reason)
        .collect();
    for item in document["paths"].as_object().unwrap().values() {
        for (method, contract) in item.as_object().unwrap() {
            let id = contract["operationId"].as_str().unwrap();
            let operation: Operation =
                serde_json::from_value(contract["operationId"].clone()).unwrap();
            assert!(seen.insert(id), "duplicate operation: {id}");
            assert_eq!(
                anonymous(method, contract),
                operation.anonymous_read(),
                "{id}"
            );
            assert_eq!(
                anonymous_write(method, contract),
                operation.anonymous_write(),
                "{id}"
            );
            let Some(reasons) = contract.get("x-reasons") else {
                assert!(!operation.implemented(), "{id}: missing reason inventory");
                continue;
            };
            let reasons = reasons.as_array().unwrap();
            assert!(!reasons.is_empty(), "{id}: empty reason inventory");
            let mut unique = BTreeSet::new();
            for reason in reasons {
                let reason = reason.as_str().unwrap();
                assert!(catalog.contains(reason), "{id}: {reason}");
                assert!(unique.insert(reason), "duplicate reason: {id}: {reason}");
            }
        }
    }
    assert_eq!(seen, enum_values::<Operation>().iter().copied().collect());
}

#[test]
fn deferred_markers_match_operation_implementation_exactly() {
    for item in document()["paths"].as_object().unwrap().values() {
        for contract in item.as_object().unwrap().values() {
            let operation: Operation =
                serde_json::from_value(contract["operationId"].clone()).unwrap();
            let expected = (!operation.implemented()).then_some(&Value::Bool(true));
            assert_eq!(contract.get("x-deferred"), expected, "{operation:?}");
        }
    }
}

#[test]
fn the_live_operation_documents_cookie_and_bearer_upgrades_and_refusals() {
    let doc = document();
    let operation = &doc["paths"]["/v1/live/projects/{projectId}"]["get"];
    assert_eq!(operation["operationId"], "openLiveChannel");
    assert_eq!(doc["security"], json!([{"session": []}]));
    assert_eq!(
        operation["security"],
        json!([{"session": []}, {"liveBearer": []}])
    );
    let bearer = &doc["components"]["securitySchemes"]["liveBearer"];
    assert_eq!(bearer["type"], "apiKey");
    assert_eq!(bearer["in"], "header");
    assert_eq!(bearer["name"], "Sec-WebSocket-Protocol");
    let origin = operation["parameters"]
        .as_array()
        .unwrap()
        .iter()
        .find(|parameter| parameter["name"] == "Origin")
        .unwrap();
    assert_eq!(origin["required"], false);
    assert_eq!(
        operation["responses"]["101"]["headers"]["Sec-WebSocket-Protocol"]["schema"]["type"],
        "string"
    );
    assert!(operation.get("x-deferred").is_none());
    let statuses: BTreeSet<_> = operation["responses"]
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();
    assert_eq!(statuses, BTreeSet::from(["101", "4XX", "503", "5XX"]));
    assert_eq!(
        operation["x-reasons"],
        json!([
            "csrf-rejected",
            "internal-error",
            "not-found",
            "operation-unavailable",
            "scope-missing",
            "session-expired",
            "unauthenticated",
            "validation-failed"
        ])
    );
    let schema = validator_at("/components/schemas/ServerMessage");
    let notice = json!({
        "type": "notice",
        "kind": "build",
        "id": "00000000-0000-0000-0000-000000000001",
        "sequence": 23,
    });
    assert!(schema.is_valid(&notice));
    assert!(schema.is_valid(&json!({"type": "resync"})));
    assert!(!schema.is_valid(&json!({"type": "notice"})));
    assert!(schema.is_valid(&json!({"type": "presence", "participants": []})));
    let connection = "00000000-0000-4000-8000-000000000001";
    assert!(schema.is_valid(&json!({"type": "leave", "connection": connection})));
    assert!(schema.is_valid(&json!({"type": "cursor", "connection": connection, "cursor": null})));
    assert!(!schema.is_valid(&json!({"type": "cursor", "cursor": null})));

    let client = validator_at("/components/schemas/ClientEvent");
    assert!(client.is_valid(&json!({"type": "cursor", "cursor": null})));
    assert!(!client.is_valid(&json!({"type": "cursor"})));
    assert!(!client.is_valid(&json!({"type": "presence", "participants": []})));
}

#[test]
fn presence_paths_share_the_entry_path_schema_and_limit_both_fields() {
    let schema = &document()["components"]["schemas"]["PresencePath"];
    assert_eq!(schema["allOf"][0]["$ref"], "#/components/schemas/EntryPath");
    let location = validator_at("/components/schemas/PresenceLocation");
    let frame = validator_at("/components/schemas/PresenceFrame");
    let mut place = json!({
        "commit": "a".repeat(40),
        "branch": "main",
        "pullRequest": null,
        "screenPath": "a".repeat(256),
        "viewport": "both",
        "colorScheme": "light",
    });
    let mut anchor = json!({
        "commit": null,
        "branch": "main",
        "screenPath": "a".repeat(256),
        "colorScheme": "light",
    });
    assert!(location.is_valid(&place));
    assert!(frame.is_valid(&anchor));

    place["commit"] = Value::Null;
    anchor["commit"] = json!("b".repeat(64));
    assert!(location.is_valid(&place));
    assert!(frame.is_valid(&anchor));
    anchor["commit"] = json!("A".repeat(64));
    assert!(!frame.is_valid(&anchor));
    anchor["commit"] = json!("b".repeat(64));

    place["screenPath"] = json!("a".repeat(257));
    anchor["screenPath"] = place["screenPath"].clone();
    assert!(!location.is_valid(&place));
    assert!(!frame.is_valid(&anchor));

    place["screenPath"] = Value::Null;
    anchor["screenPath"] = Value::Null;
    assert!(location.is_valid(&place));
    assert!(!frame.is_valid(&anchor));
    place.as_object_mut().unwrap().remove("screenPath");
    assert!(!location.is_valid(&place));

    place["screenPath"] = Value::Null;
    anchor["screenPath"] = json!("account/home");
    place.as_object_mut().unwrap().remove("commit");
    anchor.as_object_mut().unwrap().remove("commit");
    assert!(!location.is_valid(&place));
    assert!(!frame.is_valid(&anchor));
}

#[test]
fn pages_reuse_the_named_item_component() {
    let schemas = document()["components"]["schemas"].as_object().unwrap();
    let mut count = 0;
    for (name, schema) in schemas {
        if let Some(item) = name.strip_prefix("Page_") {
            assert!(schemas.contains_key(item), "{name}");
            assert_eq!(
                schema["properties"]["items"]["items"]["$ref"],
                format!("#/components/schemas/{item}")
            );
            count += 1;
        }
    }
    assert!(count > 0);
}

#[test]
fn every_session_response_references_the_shared_cookie_header() {
    let document = document();
    let description = document["components"]["headers"]["SessionCookie"]["description"]
        .as_str()
        .unwrap();
    assert!(description.contains("SameSite=Lax"), "{description}");
    assert!(!description.contains("SameSite=None"), "{description}");
    let mut operations = BTreeSet::new();
    for item in document["paths"].as_object().unwrap().values() {
        for contract in item.as_object().unwrap().values() {
            for response in contract["responses"].as_object().unwrap().values() {
                if let Some(cookie) = response.get("headers").and_then(|h| h.get("Set-Cookie")) {
                    assert_eq!(
                        cookie["$ref"], "#/components/headers/SessionCookie",
                        "{}",
                        contract["operationId"]
                    );
                    operations.insert(contract["operationId"].as_str().unwrap());
                }
            }
        }
    }
    assert_eq!(
        operations,
        BTreeSet::from([
            "rotateSession",
            "signOut",
            "verifyGitHubSignIn",
            "verifyGoogleSignIn",
            "verifyMagicLink",
            "verifyPreviewSignIn",
        ])
    );
}
