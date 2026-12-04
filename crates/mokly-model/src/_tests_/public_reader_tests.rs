//! Current public shapes round-trip; malformed relationships fail after the version gate.

use serde_json::{Value, json};

use crate::read_contract::ContractViolation;
use crate::readers::{ReadError, detail, index, index_lenient};
use crate::{canonical, canonical_view};

pub(super) fn empty_index() -> Value {
    json!({"schemaVersion":10,"identity":{"id":"a".repeat(64),"title":"Mokly"},"deploymentId":"b".repeat(64),"revision":0,
        "changesStatus":"disabled","comparisonUrl":null,"tree":[],"screens":[],"pages":[],"documents":[],"useCases":[],"components":[],"removedEntries":[]})
}

pub(super) fn metadata(path: &str) -> Value {
    json!({"path":path,"detailId":"c".repeat(64),"title":"Home","tags":[],"details":{"description":"","relatedDocs":[],"sourcePath":"specs/home.screen.html"},"changes":{"status":"disabled"}})
}

#[test]
fn index_readers_reject_nul_in_an_entry_source_path() {
    let mut value = empty_index();
    value["screens"] = json!([screen("home", None)]);
    value["screens"][0]["details"]["sourcePath"] = json!("specs/a\0.screen.html");
    value["tree"] = json!([{"kind":"entry","path":"home"}]);
    let text = value.to_string();

    let lenient = index_lenient(&text).map(|_| ());
    assert!(
        matches!(
            lenient,
            Err(ReadError::Contract {
                boundary: "catalogue index",
                message: ContractViolation::PublicPath,
            })
        ),
        "lenient reader: {lenient:?}"
    );

    let strict = index(&text).map(|_| ());
    assert!(
        matches!(
            strict,
            Err(ReadError::Contract {
                boundary: "catalogue index",
                message: ContractViolation::SourcePath,
            })
        ),
        "strict reader: {strict:?}"
    );
}

pub(super) fn screen(path: &str, parent: Option<&str>) -> Value {
    let mut value = metadata(path);
    value["kind"] = json!("screen");
    value["colorSchemes"] = json!(["light"]);
    value["propSchema"] = json!({"type":"object","additionalProperties":false,"properties":{"value":{"type":"number"}},"required":["value"]});
    value["props"] = json!({"value":["number","-0"]});
    value["controls"] = json!({"value":{"kind":"number"}});
    value["useCasePaths"] = json!([]);
    value["views"] = json!([
        {"viewport":"mobile","colorScheme":"light","comparison":{"status":"disabled"},"documentKey":"c".repeat(64)},
        {"viewport":"desktop","colorScheme":"light","comparison":{"status":"disabled"},"documentKey":"d".repeat(64)}]);
    if let Some(parent) = parent {
        value["variantOf"] = json!(parent);
    }
    value
}

#[test]
fn index_round_trips_empty_arrays_null_comparison_and_variant_tree() {
    let empty = index(&empty_index().to_string()).unwrap();
    assert_eq!(serde_json::to_value(&empty).unwrap(), empty_index());
    let mut value = empty_index();
    value["screens"] = json!([screen("home", None), screen("home/one", Some("home"))]);
    value["tree"] =
        json!([{"kind":"entry","path":"home","children":[{"kind":"entry","path":"home/one"}]}]);
    let decoded = index(&value.to_string()).unwrap();
    assert_eq!(serde_json::to_value(&decoded).unwrap(), value);
    let bytes = canonical::to_string(&decoded).unwrap();
    insta::assert_snapshot!(
        "public_index_with_variant",
        canonical_view::pretty(&bytes).unwrap()
    );
}

#[test]
fn index_accepts_a_screen_as_the_first_child_of_its_folder() {
    let mut value = empty_index();
    value["screens"] = json!([
        screen("home", None),
        screen("home/one", Some("home")),
        screen("home/guide", None)
    ]);
    value["tree"] = json!([{"kind":"folder","path":"home","title":"Home","index":"home",
        "children":[{"kind":"entry","path":"home","children":[{"kind":"entry","path":"home/one"}]},
            {"kind":"entry","path":"home/guide"}]}]);
    assert!(index(&value.to_string()).is_ok());
}

#[test]
fn index_rejects_private_fields_bad_props_and_invalid_tree_relationships() {
    let mut good = empty_index();
    good["screens"] = json!([screen("home", None)]);
    good["tree"] = json!([{"kind":"entry","path":"home"}]);
    assert!(index(&good.to_string()).is_ok());
    let mut cases = Vec::new();
    let mut value = good.clone();
    value["screens"][0]["usage"] = json!({"status":"pending"});
    cases.push(value);
    let mut value = good.clone();
    value["screens"][0]["props"]["value"] = json!(["number", "1.0"]);
    cases.push(value);
    let mut value = good.clone();
    value["screens"][0]["propSchema"]["additionalProperties"] = json!(true);
    cases.push(value);
    let mut value = good.clone();
    value["tree"] = json!([]);
    cases.push(value);
    let mut value = good.clone();
    value["tree"] = json!([{"kind":"entry","path":"home"},{"kind":"entry","path":"home"}]);
    cases.push(value);
    let mut value = good.clone();
    value["screens"][0]["variantOf"] = json!("missing");
    cases.push(value);
    let mut value = good.clone();
    value["treeOrder"] = json!(["a/b"]);
    cases.push(value);
    let mut value = good.clone();
    value["tree"][0]["hidden"] = json!(false);
    cases.push(value);
    let mut value = good.clone();
    value["tree"][0]["hidden"] = json!(true);
    cases.push(value);
    let mut value = good.clone();
    value["screens"] = json!([screen("home", None), screen("home/guide", None)]);
    value["tree"] =
        json!([{"kind":"entry","path":"home","children":[{"kind":"entry","path":"home/guide"}]}]);
    cases.push(value);
    for value in cases {
        assert!(index(&value.to_string()).is_err(), "accepted {value}");
    }
}

fn current_detail() -> Value {
    json!({"schemaVersion":4,"controlOrder":[],"identity":{"id":"a".repeat(64),"title":"Mokly"},"detailId":"c".repeat(64),"revision":0,"entry":{"path":"home","kind":"screen"},"views":[]})
}

/// The revision that the reader decodes, or the contract rule that it reports.
fn outcome(value: &Value) -> Result<Option<u64>, Option<ContractViolation>> {
    match detail(&value.to_string()) {
        Ok(detail) => Ok(detail.revision),
        Err(ReadError::Contract { message, .. }) => Err(Some(message)),
        Err(_) => Err(None),
    }
}

#[test]
fn current_and_removed_detail_fences_are_exclusive() {
    let current = current_detail();
    assert!(detail(&current.to_string()).is_ok());
    let mut current_with_generation = current.clone();
    current_with_generation["generation"] = json!("c".repeat(64));
    assert!(detail(&current_with_generation.to_string()).is_err());

    let mut valid_removed = current;
    valid_removed.as_object_mut().unwrap().remove("revision");
    valid_removed["entry"]["snapshotId"] = json!("d".repeat(64));
    valid_removed["workspace"] = json!({"comparisonEligible":false,"usedBy":[],"affected":[],"relatedComponents":[],"inputChanges":[]});
    assert!(detail(&valid_removed.to_string()).is_ok());

    let mut missing_used_by = valid_removed.clone();
    missing_used_by["workspace"]
        .as_object_mut()
        .unwrap()
        .remove("usedBy");
    assert!(matches!(
        detail(&missing_used_by.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::Workspace,
            ..
        })
    ));

    let mut missing_affected = valid_removed.clone();
    missing_affected["workspace"]
        .as_object_mut()
        .unwrap()
        .remove("affected");
    assert!(matches!(
        detail(&missing_affected.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::Workspace,
            ..
        })
    ));

    let mut private_usage = valid_removed;
    private_usage["usage"] = json!({"status":"ready"});
    assert!(matches!(
        detail(&private_usage.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::UnknownField,
            ..
        })
    ));
}

#[test]
fn an_older_stored_revision_is_valid_and_range_and_presence_violations_are_not() {
    let mut stored = current_detail();
    stored["revision"] = json!(2);
    let mut highest = stored.clone();
    highest["revision"] = json!(9_007_199_254_740_991_u64);
    let mut above = stored.clone();
    above["revision"] = json!(9_007_199_254_740_992_u64);
    let mut removed = stored.clone();
    removed["entry"]["snapshotId"] = json!("d".repeat(64));
    let mut unstamped = stored.clone();
    unstamped.as_object_mut().unwrap().remove("revision");
    for (case, value, expected) in [
        ("an older stored revision", stored, Ok(Some(2))),
        (
            "the highest revision",
            highest,
            Ok(Some(9_007_199_254_740_991)),
        ),
        (
            "a revision above the range",
            above,
            Err(Some(ContractViolation::DetailIdentity)),
        ),
        (
            "a removed detail with a revision",
            removed,
            Err(Some(ContractViolation::DetailFence)),
        ),
        (
            "a current detail without a revision",
            unstamped,
            Err(Some(ContractViolation::DetailFence)),
        ),
    ] {
        assert_eq!(outcome(&value), expected, "{case}");
    }
}
