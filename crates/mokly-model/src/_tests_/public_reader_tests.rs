//! Current public shapes round-trip; malformed relationships fail after the version gate.

use serde_json::{Value, json};

use crate::read_contract::ContractViolation;
use crate::readers::{ReadError, detail, index, reader_fixtures};
use crate::{canonical, canonical_view};

pub(super) fn empty_index() -> Value {
    json!({"schemaVersion":11,"identity":{"id":"a".repeat(64),"title":"Mokly"},"deploymentId":"b".repeat(64),"revision":0,
        "changesStatus":"disabled","comparisonUrl":null,"tree":[],"screens":[],"pages":[],"documents":[],"useCases":[],"components":[],"removedEntries":[]})
}

pub(super) fn metadata(path: &str) -> Value {
    json!({"path":path,"detailId":"c".repeat(64),"title":"Home","tags":[],"details":{"sourcePath":"specs/home.screen.html"},"changes":{"status":"disabled"}})
}

pub(super) fn screen(path: &str, parent: Option<&str>) -> Value {
    let mut value = metadata(path);
    value["kind"] = json!("screen");
    value["colorSchemes"] = json!(["light"]);
    value["useCasePaths"] = json!([]);
    value["views"] = json!([
        {"viewport":"mobile","colorScheme":"light","comparison":{"status":"disabled"}},
        {"viewport":"desktop","colorScheme":"light","comparison":{"status":"disabled"}}]);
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
    value["screens"][1]
        .as_object_mut()
        .unwrap()
        .remove("detailId");
    value["tree"] =
        json!([{"kind":"entry","path":"home","children":[{"kind":"entry","path":"home/one"}]}]);
    let decoded = index(&value.to_string()).unwrap();
    assert_eq!(serde_json::to_value(&decoded).unwrap(), value);
    let bytes = canonical::to_string(&decoded).unwrap();
    insta::assert_snapshot!(
        "public_index_with_variant",
        canonical_view::pretty(&bytes).unwrap()
    );
    for (record, field) in [(0, None), (1, Some(json!("c".repeat(64))))] {
        let mut invalid = value.clone();
        match field {
            Some(id) => invalid["screens"][record]["detailId"] = id,
            None => {
                invalid["screens"][record]
                    .as_object_mut()
                    .unwrap()
                    .remove("detailId");
            }
        }
        for result in [
            index(&invalid.to_string()),
            crate::readers::index_lenient(&invalid.to_string()),
        ] {
            assert!(matches!(
                result,
                Err(ReadError::Contract {
                    message: ContractViolation::DetailIdentity,
                    ..
                })
            ));
        }
    }
}

#[test]
fn index_accepts_a_screen_as_the_first_child_of_its_folder() {
    let mut value = empty_index();
    value["screens"] = json!([
        screen("home", None),
        screen("home/one", Some("home")),
        screen("home/guide", None)
    ]);
    value["screens"][1]
        .as_object_mut()
        .unwrap()
        .remove("detailId");
    value["tree"] = json!([{"kind":"folder","path":"home","title":"Home","index":"home",
        "children":[{"kind":"entry","path":"home","children":[{"kind":"entry","path":"home/one"}]},
            {"kind":"entry","path":"home/guide"}]}]);
    assert!(index(&value.to_string()).is_ok());
}

#[test]
fn readers_reject_private_fields_bad_props_and_invalid_tree_relationships() {
    let mut good = empty_index();
    good["screens"] = json!([screen("home", None)]);
    good["tree"] = json!([{"kind":"entry","path":"home"}]);
    assert!(index(&good.to_string()).is_ok());
    let mut cases = Vec::new();
    let mut value = good.clone();
    value["screens"][0]["usage"] = json!({"status":"pending"});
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
    for (mutation, violation) in [
        (
            ("props", "value", json!(["number", "1.0"])),
            ContractViolation::WireProps,
        ),
        (
            ("propSchema", "additionalProperties", json!(true)),
            ContractViolation::Schema,
        ),
    ] {
        let mut value = current_detail();
        let (field, key, replacement) = mutation;
        if field == "props" {
            value["entries"][0][field][key] = replacement;
        } else {
            value[field][key] = replacement;
        }
        for result in [
            detail(&value.to_string()),
            crate::readers::detail_lenient(&value.to_string()),
        ] {
            assert!(
                matches!(result, Err(ReadError::Contract { message, .. }) if message == violation)
            );
        }
    }
}

fn current_detail() -> Value {
    json!({"schemaVersion":5,"kind":"screen","path":"home","controls":{},"controlOrder":[],
        "propSchema":{"type":"object","additionalProperties":false},"identity":{"id":"a".repeat(64),"title":"Mokly"},
        "detailId":"c".repeat(64),"revision":0,"records":{"instances":[],"slots":[],"ranges":[]},
        "entries":[{"path":"home","details":{"description":"","relatedDocs":[]},"props":{},"views":[]}]})
}

/// The revision that the reader decodes, or the contract rule that it reports.
fn outcome(value: &Value) -> Result<Option<u64>, Option<ContractViolation>> {
    match detail(&value.to_string()) {
        Ok(detail) => Ok(detail.revision()),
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
    valid_removed["snapshotId"] = json!("d".repeat(64));
    valid_removed["usedBy"] = json!([]);
    valid_removed["affected"] = json!([]);
    valid_removed["entries"][0]["workspace"] =
        json!({"comparisonEligible":false,"relatedComponents":[],"inputChanges":[]});
    assert!(detail(&valid_removed.to_string()).is_ok());

    let mut missing_used_by = valid_removed.clone();
    missing_used_by.as_object_mut().unwrap().remove("usedBy");
    assert!(matches!(
        detail(&missing_used_by.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::Workspace,
            ..
        })
    ));

    let mut missing_affected = valid_removed.clone();
    missing_affected.as_object_mut().unwrap().remove("affected");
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
fn strict_detail_reads_both_usage_lists_and_rejects_invalid_rows() {
    let value = reader_fixtures::detail("components/action");
    let read = detail(&value.to_string()).unwrap();
    let parent = read.entries().next().unwrap();
    assert_eq!(
        serde_json::to_value(parent.workspace()).unwrap(),
        value["entries"][0]["workspace"]
    );
    assert_eq!(
        serde_json::to_value(parent.used_by()).unwrap(),
        value["usedBy"]
    );
    assert_eq!(
        serde_json::to_value(parent.affected()).unwrap(),
        value["affected"]
    );

    for list in ["usedBy", "affected"] {
        for (field, invalid) in reader_fixtures::invalid_usage_row_fields() {
            let mut invalid_detail = value.clone();
            invalid_detail[list][0][field] = invalid;
            assert!(
                matches!(
                    detail(&invalid_detail.to_string()),
                    Err(ReadError::Contract {
                        boundary: "entry detail",
                        message: ContractViolation::UsageRow,
                    })
                ),
                "{list}.{field}"
            );
        }
    }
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
    removed["snapshotId"] = json!("d".repeat(64));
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
