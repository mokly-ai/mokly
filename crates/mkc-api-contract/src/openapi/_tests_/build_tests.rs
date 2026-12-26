//! Build schemas keep a nullable step, one strict reference choice and closed history rows.

#![allow(clippy::unwrap_used)]

use serde_json::json;

use crate::test_support::response_validation::{document, validator_at};

#[test]
fn build_step_is_a_nullable_finite_component() {
    let validator = validator_at("/components/schemas/BuildStep");
    for value in [
        json!("checkout"),
        json!("install"),
        json!("publish"),
        json!(null),
    ] {
        assert!(validator.is_valid(&value), "{value}");
    }
    for value in [json!("unknown"), json!(0), json!({})] {
        assert!(!validator.is_valid(&value), "{value}");
    }
}

#[test]
fn request_build_keeps_one_strict_reference_choice() {
    let validator = validator_at("/components/schemas/RequestBuild");
    for value in [json!({"branch":"main"}), json!({"pullRequest":1})] {
        assert!(validator.is_valid(&value), "{value}");
    }
    for value in [
        json!({}),
        json!({"branch":null}),
        json!({"branch":""}),
        json!({"branch":"x".repeat(256)}),
        json!({"pullRequest":0}),
        json!({"branch":"main","pullRequest":1}),
        json!({"branch":"main","extra":true}),
    ] {
        assert!(!validator.is_valid(&value), "{value}");
    }
}

#[test]
fn history_rows_require_commit_fields_and_reject_old_discriminators() {
    let validator = validator_at("/components/schemas/HistoryEntry");
    let mut row = json!({
        "sha": "72d6047e8b1c5a93f0d24e6b7a1c8f35e09d4b21",
        "title": null,
        "author": null,
        "time": "2026-12-24T11:30:00Z",
        "publicationId": null,
        "uploadId": null,
        "failedBuildId": null,
        "uploadFailed": false
    });
    assert!(validator.is_valid(&row), "{row}");
    row["kind"] = json!("publication");
    assert!(!validator.is_valid(&row), "{row}");

    let mut fields = row.as_object().unwrap().clone();
    fields.remove("kind");
    for key in fields.keys() {
        let mut incomplete = fields.clone();
        incomplete.remove(key);
        assert!(!validator.is_valid(&json!(incomplete)), "missing {key}");
    }
}

#[test]
fn history_filter_and_open_trigger_are_in_the_contract() {
    let validator = validator_at("/components/schemas/Build/properties/trigger");
    assert!(validator.is_valid(&json!("open")));
    let doc = document();
    let parameters = doc["paths"]["/v1/projects/{projectId}/history"]["get"]["parameters"]
        .as_array()
        .unwrap();
    let commit = parameters.iter().find(|value| value["name"] == "commit");
    assert_eq!(
        commit.unwrap()["schema"]["pattern"],
        "^([a-f0-9]{40}|[a-f0-9]{64})$"
    );
}
