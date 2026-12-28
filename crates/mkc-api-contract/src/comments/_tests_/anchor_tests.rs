//! Anchor validation and the JSON forms shared by requests and responses.

#![allow(clippy::unwrap_used)]

use serde_json::error::Category;
use serde_json::{Value, from_value, json, to_value};

use crate::comments::anchor::Anchor;
use crate::error::{ApiError, Result};
use crate::test_support::response_validation::validator_at;

fn anchor(part: Value) -> Value {
    json!({
        "commit": "a".repeat(40),
        "screenPath": "Examples/Card",
        "viewport": "mobile",
        "colorScheme": "light",
        "part": part,
    })
}

fn element() -> Value {
    json!({
        "kind": "element",
        "owner": null,
        "path": [0],
        "tag": "button",
        "id": null,
        "className": null,
        "text": 0,
    })
}

fn assert_form(part: Value, field: &str, value: Value, valid: bool) {
    let mut part = part;
    part[field] = value;
    let input = from_value::<Anchor>(anchor(part)).unwrap();
    assert_validation(input.validate(), valid, field);
}

#[test]
fn instance_anchor_checks_key_and_label_bounds() {
    let part = json!({
        "kind": "instance",
        "key": "a1".repeat(32),
        "title": "Card",
        "instanceId": "primary",
    });
    for (value, valid) in [
        ("a".repeat(63), false),
        ("0123456789abcdef".repeat(4), true),
        ("a".repeat(65), false),
        ("A".repeat(64), false),
        ("g".repeat(64), false),
    ] {
        assert_form(part.clone(), "key", json!(value), valid);
    }
    for field in ["title", "instanceId"] {
        for (length, valid) in [(0, false), (1, true), (1024, true), (1025, false)] {
            assert_form(part.clone(), field, json!("é".repeat(length)), valid);
        }
    }
}

#[test]
fn element_anchor_checks_owner_key_and_copy() {
    for kind in ["instance", "slot"] {
        for (key, copy, valid) in [
            ("a".repeat(64), 0_i64, true),
            ("a".repeat(64), -1, false),
            ("a".repeat(64), 9_007_199_254_740_991, true),
            ("a".repeat(64), 9_007_199_254_740_992, false),
            ("A".repeat(64), 0, false),
        ] {
            assert_form(
                element(),
                "owner",
                json!({"kind": kind, "key": key, "copy": copy}),
                valid,
            );
        }
    }
}

#[test]
fn element_anchor_checks_path_and_label_bounds() {
    for (length, valid) in [(0, false), (1, true), (1024, true), (1025, false)] {
        assert_form(element(), "path", json!(vec![0; length]), valid);
    }
    for (index, valid) in [
        (-1_i64, false),
        (9_007_199_254_740_991, true),
        (9_007_199_254_740_992, false),
    ] {
        assert_form(element(), "path", json!([index]), valid);
    }
    for (length, valid) in [(0, false), (1, true), (1024, true), (1025, false)] {
        assert_form(element(), "tag", json!("é".repeat(length)), valid);
    }
    for field in ["id", "className"] {
        assert_form(element(), field, Value::Null, true);
        for (length, valid) in [(0, true), (1024, true), (1025, false)] {
            assert_form(element(), field, json!("é".repeat(length)), valid);
        }
    }
}

#[test]
fn element_text_accepts_the_unsigned_32_bit_range() {
    for text in [0_i64, 4_294_967_295] {
        assert_form(element(), "text", json!(text), true);
    }
    for text in [-1_i64, 4_294_967_296] {
        let mut part = element();
        part["text"] = json!(text);
        let result = from_value::<Anchor>(anchor(part));
        assert_eq!(
            result.err().map(|error| error.classify()),
            Some(Category::Data),
            "{text}"
        );
    }
}

#[test]
fn anchor_step_index_can_be_omitted_but_cannot_be_null_or_negative() {
    let screen = anchor(json!({"kind": "screen"}));
    let value = from_value::<Anchor>(screen.clone()).unwrap();
    assert_eq!(to_value(&value).unwrap().get("stepIndex"), None);
    let mut explicit_null = screen.clone();
    explicit_null["stepIndex"] = Value::Null;
    let result = from_value::<Anchor>(explicit_null);
    assert_eq!(
        result.err().map(|error| error.classify()),
        Some(Category::Data)
    );

    for (index, valid) in [
        (-1_i64, false),
        (0, true),
        (9_007_199_254_740_991, true),
        (9_007_199_254_740_992, false),
    ] {
        let mut input = screen.clone();
        input["stepIndex"] = json!(index);
        let result = from_value::<Anchor>(input).unwrap().validate();
        assert_validation(result, valid, &index.to_string());
    }
}

#[test]
fn anchor_screen_path_uses_the_shared_entry_path_rules() {
    let screen = anchor(json!({"kind": "screen"}));
    for (path, valid) in [
        ("".into(), false),
        ("a".into(), true),
        ("a".repeat(2048), true),
        ("a".repeat(2049), false),
        ("a//b".into(), false),
        ("a/CON".into(), false),
        ("Mokly-Generated/a".into(), false),
    ] {
        let mut input = screen.clone();
        input["screenPath"] = json!(path);
        let result = from_value::<Anchor>(input);
        let error = if valid { None } else { Some(Category::Data) };
        assert_eq!(
            result.err().map(|error| error.classify()),
            error,
            "{path:?}"
        );
    }
}

#[test]
fn anchor_requires_a_full_lowercase_commit_sha() {
    let validator = validator_at("/components/schemas/Anchor");
    for (commit, valid) in [
        ("0".repeat(39), false),
        ("a".repeat(40), true),
        ("a".repeat(41), false),
        ("A".repeat(40), false),
        ("g".repeat(64), false),
        ("f".repeat(64), true),
        ("f".repeat(65), false),
    ] {
        let mut input = anchor(json!({"kind": "screen"}));
        input["commit"] = json!(commit);
        assert_eq!(validator.is_valid(&input), valid, "{commit}");
        assert_validation(
            from_value::<Anchor>(input).unwrap().validate(),
            valid,
            &commit,
        );
    }
}

#[test]
fn anchor_variants_are_closed_and_nullable_fields_are_required() {
    let validator = validator_at("/components/schemas/Anchor");
    let mut part = element();
    let with_nulls = anchor(part.clone());
    assert!(validator.is_valid(&with_nulls));
    assert_eq!(
        to_value(from_value::<Anchor>(with_nulls.clone()).unwrap()).unwrap(),
        with_nulls
    );
    for field in ["owner", "id", "className"] {
        let mut absent = part.clone();
        absent.as_object_mut().unwrap().remove(field);
        let input = anchor(absent);
        assert!(!validator.is_valid(&input), "{field}");
        let result = from_value::<Anchor>(input);
        assert_eq!(
            result.err().map(|error| error.classify()),
            Some(Category::Data),
            "{field}"
        );
    }
    part["owner"] = json!({"kind": "root", "copy": 0});
    for input in [
        anchor(part),
        anchor(json!({"kind": "screen", "tag": "button"})),
    ] {
        assert!(!validator.is_valid(&input), "{input}");
        let result = from_value::<Anchor>(input.clone());
        assert_eq!(
            result.err().map(|error| error.classify()),
            Some(Category::Data),
            "{input}"
        );
    }
}

fn assert_validation(result: Result<()>, valid: bool, case: &str) {
    let actual = result.map_err(|error| matches!(error, ApiError::ValidationFailed));
    assert_eq!(actual, if valid { Ok(()) } else { Err(true) }, "{case}");
}
