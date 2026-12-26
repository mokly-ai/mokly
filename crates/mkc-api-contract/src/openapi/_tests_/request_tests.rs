//! Optional request fields keep absence semantics without accepting null in the contract.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, json};

use crate::agent_sessions::view_sandbox::{StartViewSandbox, ViewSandboxPreparation};
use crate::github::input::{Install, Start};
use crate::input::MagicLink;
use crate::test_support::response_validation::{document, validator_at};

#[test]
fn webhook_request_schemas_are_explicitly_open_objects() {
    for path in ["/v1/github/webhooks", "/v1/billing/webhooks"] {
        let pointer = format!(
            "/paths/{}/post/requestBody/content/application~1json/schema",
            path.replace('/', "~1")
        );
        let schema = document().pointer(&pointer).unwrap();
        assert_eq!(schema["type"], "object", "{path}");
        assert_eq!(schema["additionalProperties"], true, "{path}");
        assert!(validator_at(&pointer).is_valid(&json!({
            "providerField": {"nested": [1, true, null, "value"]}
        })));
    }
}

#[test]
fn serde_optional_inputs_stay_optional_and_nonnullable() {
    assert!(
        serde_json::from_value::<MagicLink>(json!({"email":"person@example.com"}))
            .unwrap()
            .return_to
            .is_none()
    );
    assert!(
        serde_json::from_value::<Start>(json!({}))
            .unwrap()
            .return_to
            .is_none()
    );
    assert!(
        serde_json::from_value::<Install>(
            json!({"workspaceId":"00000000-0000-0000-0000-000000000000"})
        )
        .unwrap()
        .return_to
        .is_none()
    );
    for (component, field) in [
        ("MagicLinkRequest", "returnTo"),
        ("Start", "returnTo"),
        ("Install", "returnTo"),
    ] {
        let schema = &document()["components"]["schemas"][component];
        assert!(
            !schema["required"]
                .as_array()
                .is_some_and(|required| required.contains(&json!(field)))
        );
        assert!(
            !validator_at(&format!(
                "/components/schemas/{component}/properties/{field}"
            ))
            .is_valid(&Value::Null)
        );
    }
}

#[test]
fn no_optional_request_property_becomes_nullable() {
    let mut checked = 0;
    for (path, item) in document()["paths"].as_object().unwrap() {
        for (method, operation) in item.as_object().unwrap() {
            if operation.get("requestBody").is_some() {
                let pointer = format!(
                    "/paths/{}/{method}/requestBody/content/application~1json/schema",
                    path.replace('/', "~1")
                );
                if let Some(schema) = document().pointer(&pointer) {
                    checked += inspect(schema, &pointer);
                }
            }
        }
    }
    assert!(checked > 0);
}

fn inspect(schema: &Value, pointer: &str) -> usize {
    if let Some(reference) = schema["$ref"].as_str() {
        let pointer = reference.strip_prefix('#').unwrap();
        return inspect(document().pointer(pointer).unwrap(), pointer);
    }
    let mut checked = 0;
    if let Some(properties) = schema["properties"].as_object() {
        for (name, property) in properties {
            let child = format!("{pointer}/properties/{name}");
            let required = schema["required"]
                .as_array()
                .is_some_and(|fields| fields.contains(&json!(name)));
            if !required {
                assert!(
                    !validator_at(&child).is_valid(&Value::Null),
                    "nullable optional input: {child}"
                );
                checked += 1;
            }
            checked += inspect(property, &child);
        }
    }
    for keyword in ["allOf", "oneOf", "anyOf"] {
        for (index, branch) in schema[keyword].as_array().into_iter().flatten().enumerate() {
            checked += inspect(branch, &format!("{pointer}/{keyword}/{index}"));
        }
    }
    checked
}

#[test]
fn a_view_sandbox_start_names_the_head_or_one_full_commit() {
    let start = |body: Value| serde_json::from_value::<StartViewSandbox>(body).unwrap();
    let branch = json!({"kind": "branch", "name": "topic"});
    assert!(
        start(json!({"reference": branch, "commit": null}))
            .validate()
            .is_ok()
    );
    let sha = "72d6047e8b1c5a93f0d24e6b7a1c8f35e09d4b21";
    assert!(
        start(json!({"reference": branch, "commit": sha}))
            .validate()
            .is_ok()
    );
    for commit in ["72d6047", "72D6047E8B1C5A93F0D24E6B7A1C8F35E09D4B21", ""] {
        let body = json!({"reference": branch, "commit": commit});
        assert!(start(body).validate().is_err(), "{commit}");
    }
    let empty = json!({"reference": {"kind": "branch", "name": ""}, "commit": null});
    assert!(start(empty).validate().is_err());
}

#[test]
fn background_preparation_uses_a_coarse_outcome_without_build_details() {
    let post = &document()["paths"]["/v1/projects/{projectId}/view-sandboxes"]["post"];
    let mode = post["parameters"]
        .as_array()
        .unwrap()
        .iter()
        .find(|parameter| parameter["name"] == "mode")
        .unwrap();
    assert_eq!(mode["in"], "query");
    assert_eq!(mode["required"], false);
    assert_eq!(mode["schema"]["enum"], json!(["background"]));

    let validate = validator_at(
        "/paths/~1v1~1projects~1{projectId}~1view-sandboxes/post/responses/200/content/application~1json/schema",
    );
    for (outcome, name) in [
        (ViewSandboxPreparation::Waiting, "waiting"),
        (ViewSandboxPreparation::Failed, "failed"),
        (ViewSandboxPreparation::Ready, "ready"),
        (ViewSandboxPreparation::Stale, "stale"),
    ] {
        let value = serde_json::to_value(outcome).unwrap();
        assert_eq!(value, json!({"outcome": name}));
        assert!(validate.is_valid(&value), "{value}");
    }
    let with_build_details = json!({
        "outcome": "waiting",
        "buildId": "00000000-0000-0000-0000-000000000001",
        "state": "running",
    });
    assert!(
        !validate.is_valid(&with_build_details),
        "background preparation must reject build details: {with_build_details}"
    );
}
