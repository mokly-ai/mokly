//! Tagged replies refuse unknown fields, and live messages accept them.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, from_value, json, to_value};
use utoipa::Modify;
use utoipa::openapi::OpenApi;

use super::tagged::ClosedTaggedVariants;
use crate::test_support::response_validation::validator_at;

#[test]
fn tagged_replies_refuse_an_unknown_field_and_live_messages_accept_it() {
    let id = "00000000-0000-4000-8000-000000000001";
    for (name, accepts_unknown, message) in [
        (
            "AgentSessionCredits",
            false,
            json!({"kind": "overage", "spentCents": 5, "limitCents": 10}),
        ),
        (
            "AgentFileDiffView",
            false,
            json!({"result": "file-not-found"}),
        ),
        (
            "ApiKeyOwner",
            false,
            json!({"kind": "project", "projectId": id}),
        ),
        (
            "SetWorkspaceAgentLogin",
            false,
            json!({"kind": "api-key", "apiKey": "secret"}),
        ),
        ("ServerSignal", true, json!({"type": "resync"})),
        (
            "ServerSignal",
            true,
            json!({"type": "notice", "kind": "build", "id": id, "sequence": 1}),
        ),
        (
            "PresenceSignal",
            true,
            json!({"type": "leave", "connection": id}),
        ),
        (
            "PresenceEvent",
            true,
            json!({"type": "cursor", "cursor": null}),
        ),
        (
            "PresenceUpdate",
            true,
            json!({"type": "cursor", "cursor": null, "connection": id}),
        ),
    ] {
        let schema = validator_at(&format!("/components/schemas/{name}"));
        assert!(schema.is_valid(&message), "{name}: {message}");
        let mut unknown = message;
        unknown["unknown"] = Value::Bool(true);
        assert_eq!(
            schema.is_valid(&unknown),
            accepts_unknown,
            "{name}: {unknown}"
        );
    }
}

#[test]
fn variants_of_an_inline_union_are_closed_and_other_schemas_keep_their_rule() {
    let variant = json!({"type": "object", "properties": {"kind": {"type": "string"}}});
    let mut closed = variant.clone();
    closed["additionalProperties"] = json!(false);
    let map = json!({"type": "object", "additionalProperties": {"type": "string"}});
    let document = |variant: &Value| {
        let union = json!({"oneOf": [variant, map, {"type": "null"}]});
        json!({
            "openapi": "3.1.0",
            "info": {"title": "test", "version": "1"},
            "paths": {},
            "components": {"schemas": {
                "Field": {"type": "object", "properties": {"union": union}},
                "List": {"type": "array", "items": union},
                "All": {"allOf": [union]},
                "Any": {"anyOf": [union]},
                "Nested": {"oneOf": [union]},
            }},
        })
    };
    let mut value: OpenApi = from_value(document(&variant)).unwrap();
    ClosedTaggedVariants.modify(&mut value);
    assert_eq!(to_value(value).unwrap(), document(&closed));
}
