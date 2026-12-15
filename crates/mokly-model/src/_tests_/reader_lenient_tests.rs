//! Receiver readers retain known content and ignore additive record fields.

use serde_json::{Value, json};

use crate::read_contract::ContractViolation;
use crate::readers::reader_fixtures;
use crate::readers::{self, ReadError};

#[test]
fn lenient_index_ignores_additive_fields_at_every_record_depth() {
    let expected = reader_fixtures::index();
    let mut extended = expected.clone();
    reader_fixtures::extend(&mut extended);
    extended["treeOrder"] = json!(["a/b"]);
    extended["tree"][0]["order"] = json!(["a/b"]);
    extended["tree"][0]["children"][0]["order"] = json!(["a/b"]);
    let result = readers::index_lenient(&extended.to_string());
    assert!(result.is_ok(), "{result:?}");
    assert_eq!(serde_json::to_value(result.unwrap()).unwrap(), expected);
}

#[test]
fn index_readers_keep_story_metadata_when_present() {
    let mut value = reader_fixtures::index();
    let story = json!({
        "name": "Collapsed",
        "url": "https://example.com/storybook/?path=/story/menu--collapsed"
    });
    value["components"][0]["story"] = story.clone();
    let strict = readers::index(&value.to_string()).unwrap();
    assert_eq!(
        serde_json::to_value(&strict.components[0]).unwrap()["story"],
        story
    );
    value["components"][0]["story"]["later"] = json!(true);
    let lenient = readers::index_lenient(&value.to_string()).unwrap();
    assert_eq!(
        serde_json::to_value(&lenient.components[0]).unwrap()["story"],
        story
    );
}

#[test]
fn lenient_details_ignore_additive_fields_in_current_and_historical_records() {
    for value in reader_fixtures::details() {
        let expected = readers::detail(&value.to_string()).unwrap();
        let mut extended = value;
        reader_fixtures::extend(&mut extended);
        if let Some(before) = extended["entries"][0].get_mut("before") {
            before["later"] = json!(1);
        }
        let result = readers::detail_lenient(&extended.to_string());
        assert!(result.is_ok(), "{}: {result:?}", extended["path"]);
        assert_eq!(result.unwrap(), expected, "{}", extended["path"]);
    }

    let mut failures = Vec::new();
    for (path, pointer, field, additive) in [
        (
            "product/browse/home/retired",
            "",
            "deploymentId",
            json!("d".repeat(64)),
        ),
        (
            "product/browse/home",
            "",
            "generation",
            json!("f".repeat(64)),
        ),
        (
            "product/browse/home",
            "/entries/0",
            "schemaVersion",
            json!(6),
        ),
        (
            "product/browse/home",
            "/entries/0/details",
            "rationale",
            json!("It opens the product."),
        ),
    ] {
        let mut value = reader_fixtures::detail(path);
        let expected = readers::detail(&value.to_string()).unwrap();
        value.pointer_mut(pointer).unwrap()[field] = additive;
        let text = value.to_string();
        let strict = readers::detail(&text);
        assert!(
            matches!(
                strict,
                Err(ReadError::Contract {
                    boundary: "entry detail",
                    message: ContractViolation::UnknownField,
                })
            ),
            "{path} {pointer}/{field}: {strict:?}"
        );
        let lenient = readers::detail_lenient(&text);
        if !matches!(&lenient, Ok(decoded) if decoded == &expected) {
            failures.push((field, lenient));
        }
    }
    assert!(failures.is_empty(), "{failures:?}");
}

#[test]
fn lenient_detail_keeps_rows_that_differ_only_in_an_unknown_field() {
    let mut value = reader_fixtures::detail("components/action");
    let row = value["usedBy"][0].clone();
    let mut extended = row.clone();
    extended["later"] = json!(1);
    value["usedBy"] = json!([row, extended]);
    let read = readers::detail_lenient(&value.to_string()).unwrap();
    let actual = read.entries().next().unwrap().used_by();
    assert_eq!(serde_json::to_value(actual).unwrap(), json!([row, row]));
}

#[test]
fn lenient_detail_rejects_invalid_usage_row_keys_and_counts() {
    let value = reader_fixtures::detail("components/action");
    for (field, invalid) in reader_fixtures::invalid_usage_row_fields() {
        let mut invalid_detail = value.clone();
        invalid_detail["affected"][0][field] = invalid;
        assert!(
            matches!(
                readers::detail_lenient(&invalid_detail.to_string()),
                Err(ReadError::Contract {
                    boundary: "entry detail",
                    message: ContractViolation::UsageRow,
                })
            ),
            "{field}"
        );
    }
}

#[test]
fn entry_detail_readers_keep_the_same_document_marker() {
    let fixture = reader_fixtures::detail("components/action");
    let decoded = readers::detail_lenient(&fixture.to_string()).unwrap();
    let markers: Vec<_> = decoded
        .entries()
        .next()
        .unwrap()
        .views()
        .map(|view| view.same_document())
        .collect();
    assert_eq!(markers[..2], [true, false]);
    assert_eq!(readers::detail(&fixture.to_string()).unwrap(), decoded);
}

#[test]
fn strict_readers_report_unknown_fields_after_typed_decoding() {
    for pointer in [
        "",
        "/identity",
        "/components/0",
        "/components/0/details",
        "/tree/0",
        "/useCases/0/steps/0",
        "/live",
    ] {
        let mut value = reader_fixtures::index();
        value.pointer_mut(pointer).unwrap()["later"] = json!(1);
        assert!(
            matches!(
                readers::index(&value.to_string()),
                Err(ReadError::Contract {
                    boundary: "catalogue index",
                    message: ContractViolation::UnknownField
                })
            ),
            "{pointer}"
        );
    }
    for pointer in [
        "",
        "/entries/0",
        "/entries/0/details",
        "/controls/label",
        "/controls/tone/options/0",
        "/entries/0/before",
        "/entries/0/views/0/usage",
        "/records/instances/0",
        "/records/instances/0/owner",
        "/entries/0/views/0/resourceEvidence/rules/0/owner",
        "/entries/0/reasons/0",
        "/entries/0/workspace",
    ] {
        let mut value = reader_fixtures::detail(if pointer.starts_with("/controls/") {
            "components/action"
        } else {
            "product/browse/home"
        });
        value.pointer_mut(pointer).unwrap()["later"] = json!(1);
        assert!(
            matches!(
                readers::detail(&value.to_string()),
                Err(ReadError::Contract {
                    boundary: "entry detail",
                    message: ContractViolation::UnknownField
                })
            ),
            "{pointer}"
        );
    }
}

#[test]
fn lenient_readers_keep_schema_props_and_known_field_checks() {
    let mut value = reader_fixtures::detail("components/action");
    value["controls"]["label"]["kind"] = json!("color");
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Invalid { .. })
    ));
    let mut value = reader_fixtures::detail("components/action");
    value["propSchema"]["later"] = json!(1);
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Invalid { .. })
    ));
    let mut value = reader_fixtures::detail("components/action");
    value["entries"][0]["props"]["extra"] = json!(["boolean", true]);
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::PropsSchema,
            ..
        })
    ));
    let mut value = reader_fixtures::detail("product/browse/home");
    value["records"]["instances"][0]["props"]["constructor"] = json!(["null"]);
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::UsageProps,
            ..
        })
    ));
    value["schemaVersion"] = json!(3);
    value["token"] = json!("private");
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Version { expected: 5, .. })
    ));
    assert!(matches!(
        readers::index_lenient("{"),
        Err(ReadError::Invalid { .. })
    ));
    assert!(matches!(
        readers::detail_lenient("{"),
        Err(ReadError::Invalid { .. })
    ));
    let mut value = reader_fixtures::index();
    value["schemaVersion"] = json!(9);
    value["token"] = Value::Null;
    assert!(matches!(
        readers::index_lenient(&value.to_string()),
        Err(ReadError::Version { expected: 11, .. })
    ));
}
