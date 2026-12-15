//! Public kind fixtures, structural rules for historical records and details,
//! and the source path rule of both index readers.

use std::fmt::Debug;

use serde_json::{Value, json};

use crate::read_contract::ContractViolation;
use crate::readers::public_reader_tests::{empty_index, metadata, screen};
use crate::readers::{ReadError, index, index_lenient};

fn page(path: &str) -> Value {
    let mut value = metadata(path);
    value["kind"] = json!("page");
    value
}

fn removed() -> Value {
    let mut entry = page("old");
    entry["changes"] = json!({"status":"ready","kind":"removed","included":true});
    json!({"entry":entry,"folderTitles":[],"snapshotId":"d".repeat(64)})
}

fn generation_url() -> String {
    format!("mokly-viewer/diffs/generations/{}/", "c".repeat(64))
}

pub(super) fn expect_contract<T: Debug>(result: Result<T, ReadError>, expected: ContractViolation) {
    let error = result.unwrap_err();
    let ReadError::Contract { message, .. } = error else {
        panic!("{error:?}")
    };
    assert_eq!(message, expected);
}

#[test]
fn every_entry_kind_and_a_removed_record_round_trip() {
    let mut value = empty_index();
    let mut home = screen("home", None);
    home["useCasePaths"] = json!(["tour"]);
    let mut component = screen("button", None);
    component.as_object_mut().unwrap().remove("useCasePaths");
    component["kind"] = json!("component");
    component["slots"] = json!([]);
    component["suppliedSlots"] = json!([]);
    component["comparison"] = json!({"status":"disabled"});
    let mut document = metadata("guide");
    document["kind"] = json!("document");
    document["colorSchemes"] = json!(["light"]);
    let mut flow = metadata("tour");
    flow["kind"] = json!("use-case");
    flow["steps"] = json!([{"screenPath":"home"}]);
    value["screens"] = json!([home]);
    value["components"] = json!([component]);
    value["pages"] = json!([page("about")]);
    value["documents"] = json!([document]);
    value["useCases"] = json!([flow]);
    value["tree"] = json!([{"kind":"entry","path":"about"},{"kind":"entry","path":"button"},
        {"kind":"entry","path":"guide"},{"kind":"entry","path":"home"},{"kind":"entry","path":"tour"}]);
    value["removedEntries"] = json!([removed()]);
    value["comparisonUrl"] = json!(generation_url());
    assert_eq!(
        serde_json::to_value(index(&value.to_string()).unwrap()).unwrap(),
        value
    );
}

#[test]
fn invalid_removed_records_and_generation_urls_are_rejected() {
    let mut good = empty_index();
    good["removedEntries"] = json!([removed()]);
    good["comparisonUrl"] = json!(generation_url());
    assert!(index(&good.to_string()).is_ok());
    let mut cases = Vec::new();
    for (pointer, replacement, expected) in [
        (
            "/comparisonUrl",
            json!("not/a/generation/url"),
            ContractViolation::ComparisonUrl,
        ),
        (
            "/comparisonUrl",
            json!(format!("{}review.json", generation_url())),
            ContractViolation::ComparisonUrl,
        ),
        (
            "/changesStatus",
            json!("ready"),
            ContractViolation::BaseCommit,
        ),
        (
            "/removedEntries/0/entry/previousPath",
            json!("earlier"),
            ContractViolation::RemovedPreviousPath,
        ),
        (
            "/removedEntries/0/parentTitle",
            json!("Parent"),
            ContractViolation::RemovedParentTitle,
        ),
        (
            "/removedEntries/0/snapshotId",
            json!("not-a-hash"),
            ContractViolation::Snapshot,
        ),
        (
            "/removedEntries/0/entry/changes/kind",
            json!("changed"),
            ContractViolation::RemovedChanges,
        ),
    ] {
        let mut value = good.clone();
        if pointer.ends_with("previousPath") {
            value["removedEntries"][0]["entry"]["previousPath"] = replacement;
        } else if pointer.ends_with("parentTitle") {
            value["removedEntries"][0]["parentTitle"] = replacement;
        } else {
            *value.pointer_mut(pointer).unwrap() = replacement;
        }
        cases.push((value, expected));
    }
    let mut value = good.clone();
    value["removedEntries"][0]
        .as_object_mut()
        .unwrap()
        .remove("snapshotId");
    cases.push((value, ContractViolation::MissingSnapshot));
    let mut value = good.clone();
    value["removedEntries"]
        .as_array_mut()
        .unwrap()
        .push(removed());
    cases.push((value, ContractViolation::DuplicateRemovedPath));
    let mut value = good.clone();
    let mut other = removed();
    other["entry"]["path"] = json!("other");
    value["removedEntries"].as_array_mut().unwrap().push(other);
    cases.push((value, ContractViolation::Snapshot));
    let mut value = good.clone();
    value["baseCommit"] = json!("b".repeat(40));
    cases.push((value, ContractViolation::BaseCommit));
    let mut value = good.clone();
    value["changesStatus"] = json!("ready");
    value["baseCommit"] = json!("B".repeat(40));
    cases.push((value, ContractViolation::BaseCommit));
    for (value, expected) in cases {
        expect_contract(index(&value.to_string()), expected);
    }
}

#[test]
fn current_entries_cannot_have_removed_aggregate_changes() {
    let mut value = empty_index();
    let mut current = page("about");
    current["changes"] = json!({"status":"ready","kind":"removed","included":true});
    value["pages"] = json!([current]);
    value["tree"] = json!([{"kind":"entry","path":"about"}]);
    expect_contract(index(&value.to_string()), ContractViolation::CurrentRemoved);
}

#[test]
fn historical_variants_require_a_nonempty_parent_title() {
    let mut value = empty_index();
    let mut variant = screen("old/one", Some("old"));
    variant["changes"] = json!({"status":"ready","kind":"removed","included":true});
    value["comparisonUrl"] = json!(generation_url());
    value["removedEntries"] = json!([{"entry":variant,"parentTitle":"Former parent","folderTitles":[],"snapshotId":"d".repeat(64)}]);
    assert!(index(&value.to_string()).is_ok());
    for title in [json!(""), json!("   ")] {
        value["removedEntries"][0]["parentTitle"] = title;
        expect_contract(
            index(&value.to_string()),
            ContractViolation::RemovedParentTitle,
        );
    }
    value["removedEntries"][0]["parentTitle"] = json!(42);
    assert!(matches!(
        index(&value.to_string()),
        Err(ReadError::Invalid {
            boundary: "catalogue index",
            ..
        })
    ));
    value["removedEntries"][0]
        .as_object_mut()
        .unwrap()
        .remove("parentTitle");
    expect_contract(
        index(&value.to_string()),
        ContractViolation::RemovedParentTitle,
    );
    value["removedEntries"] = json!([removed()]);
    value["comparisonUrl"] = Value::Null;
    value["removedEntries"][0]
        .as_object_mut()
        .unwrap()
        .remove("snapshotId");
    assert!(index(&value.to_string()).is_ok());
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
