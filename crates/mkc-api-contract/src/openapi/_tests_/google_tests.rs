//! The public contract for the two Google sign-in operations.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, json, to_value};

use crate::configuration::ConfigurationView;
use crate::operation::{Operation, OptionalConfiguration};
use crate::test_support::response_validation::{document, validator_at};

const START: &str = "/paths/~1v1~1auth~1google/post";
const CALLBACK: &str = "/paths/~1v1~1auth~1google~1callback/post";
const REQUEST: &str = "requestBody/content/application~1json/schema";
const ANSWER: &str = "responses/200/content/application~1json/schema";

#[test]
fn google_start_documents_an_optional_destination_and_uncached_flow() {
    let operation = signed_out_post(START, "startGoogleSignIn");
    assert_eq!(
        operation["x-reasons"],
        json!([
            "csrf-rejected",
            "internal-error",
            "operation-unavailable",
            "payload-too-large",
            "rate-limited",
            "validation-failed",
        ])
    );
    let input = validator_at(&format!("{START}/{REQUEST}"));
    for valid in [json!({}), json!({"returnTo": "/dashboard"})] {
        assert!(input.is_valid(&valid), "{valid}");
    }
    for invalid in [json!([]), json!({"returnTo": null}), json!({"state": "a"})] {
        assert!(!input.is_valid(&invalid), "{invalid}");
    }

    let answer = validator_at(&format!("{START}/{ANSWER}"));
    let mut flow = json!({
        "authorizeUrl": "https://accounts.google.com/o/oauth2/v2/auth",
        "state": "a".repeat(64),
        "codeVerifier": "1".repeat(64),
    });
    assert!(answer.is_valid(&flow), "{flow}");
    flow["codeVerifier"] = json!("1".repeat(63));
    assert!(!answer.is_valid(&flow), "{flow}");
    let schema = &document()["components"]["schemas"]["GoogleConnection"];
    assert_eq!(schema["properties"]["authorizeUrl"]["format"], "uri");
    let retry_after = &operation["responses"]["429"]["headers"]["Retry-After"]["schema"];
    assert_eq!(retry_after["type"], "integer");
    assert_eq!(retry_after["minimum"].as_f64(), Some(1.0));
}

#[test]
fn google_callback_documents_the_exact_input_and_issues_a_session() {
    let operation = signed_out_post(CALLBACK, "verifyGoogleSignIn");
    assert_eq!(
        operation["x-reasons"],
        json!([
            "csrf-rejected",
            "google-auth-invalid",
            "google-email-unverified",
            "google-identity-conflict",
            "internal-error",
            "operation-unavailable",
            "payload-too-large",
            "sign-ups-closed",
            "unavailable",
            "validation-failed",
        ])
    );
    assert_eq!(
        document().pointer(&format!("{CALLBACK}/{ANSWER}")),
        Some(&json!({"$ref": "#/components/schemas/SessionIssued"}))
    );
    let input = validator_at(&format!("{CALLBACK}/{REQUEST}"));
    let valid = json!({"code": "c", "state": "a".repeat(64), "codeVerifier": "1".repeat(64)});
    assert!(input.is_valid(&valid), "{valid}");
    let mut longest = valid.clone();
    longest["code"] = json!("c".repeat(1024));
    assert!(input.is_valid(&longest), "{longest}");

    for (field, value) in [
        ("code", json!("")),
        ("code", json!("c".repeat(1025))),
        ("state", json!("A".repeat(64))),
        ("codeVerifier", json!("1".repeat(63))),
        ("returnTo", json!("/dashboard")),
    ] {
        let mut invalid = valid.clone();
        invalid[field] = value;
        assert!(!input.is_valid(&invalid), "invalid {field}: {invalid}");
    }
    for field in ["code", "state", "codeVerifier"] {
        let mut missing = valid.clone();
        missing.as_object_mut().unwrap().remove(field);
        assert!(!input.is_valid(&missing), "missing {field}: {missing}");
    }
}

fn signed_out_post(pointer: &str, id: &str) -> &'static Value {
    let operation = document().pointer(pointer).unwrap_or(&Value::Null);
    assert_eq!(operation["operationId"], id);
    assert_eq!(operation["security"], json!([]));
    assert_eq!(operation["requestBody"]["required"], true);
    let parameters = operation["parameters"].as_array().unwrap();
    assert_eq!(parameters.len(), 1);
    assert_eq!(parameters[0]["name"], "Origin");
    assert_eq!(parameters[0]["in"], "header");
    assert_eq!(parameters[0]["required"], true);
    assert_eq!(
        operation["responses"]["200"]["headers"]["Cache-Control"]["schema"]["enum"],
        json!(["no-store"])
    );
    operation
}

#[test]
fn google_operations_use_their_own_configuration_and_no_bearer_scope() {
    for (id, expected) in [
        ("startGoogleSignIn", Operation::StartGoogleSignIn),
        ("verifyGoogleSignIn", Operation::VerifyGoogleSignIn),
    ] {
        let operation = Operation::parse(id).unwrap();
        assert_eq!(operation, expected);
        assert_eq!(
            operation.optional_configuration(),
            Some(OptionalConfiguration::Google),
            "{id}"
        );
        assert!(!operation.checks_bearer_scope(), "{id}");
    }
    assert!(OptionalConfiguration::ALL.contains(&OptionalConfiguration::Google));
}

#[test]
fn configuration_always_serializes_and_requires_the_google_flag() {
    let pointer = "/components/schemas/Configuration";
    let schema = validator_at(pointer);
    let mut answer = to_value(ConfigurationView::default()).unwrap();
    assert_eq!(answer["google"], false);
    assert!(schema.is_valid(&answer), "{answer}");
    answer["google"] = json!(true);
    assert!(schema.is_valid(&answer), "{answer}");
    answer.as_object_mut().unwrap().remove("google");
    assert!(!schema.is_valid(&answer), "{answer}");
}
