//! Build schemas keep a nullable step, one strict reference choice and closed history variants.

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
fn history_variants_are_closed_discriminated_objects() {
    let variants = document()["components"]["schemas"]["HistoryEntry"]["oneOf"]
        .as_array()
        .unwrap();
    assert_eq!(variants.len(), 2);
    for (variant, kind) in variants.iter().zip(["publication", "build"]) {
        assert_eq!(variant["additionalProperties"], false, "{kind}");
        assert_eq!(variant["properties"]["kind"]["enum"], json!([kind]));
        let required = variant["required"].as_array().unwrap();
        assert!(required.contains(&json!("kind")));
        assert!(required.contains(&json!(kind)));
    }
}
