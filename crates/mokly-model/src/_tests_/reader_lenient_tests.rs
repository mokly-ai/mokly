//! Receiver readers retain known content and ignore additive record fields.

use serde_json::{Value, json};

use crate::read_contract::ContractViolation;
use crate::readers::reader_fixtures;
use crate::readers::{self, ReadError};

#[test]
fn lenient_index_ignores_additive_fields_at_every_record_depth() {
    let value = reader_fixtures::index();
    let expected = value.clone();
    let mut extended = value;
    reader_fixtures::extend(&mut extended);
    let result = readers::index_lenient(&extended.to_string());
    assert!(result.is_ok(), "{result:?}");
    assert_eq!(serde_json::to_value(result.unwrap()).unwrap(), expected);
}

#[test]
fn lenient_details_ignore_additive_fields_in_current_and_historical_records() {
    for value in reader_fixtures::details() {
        let expected = value.clone();
        let mut extended = value;
        reader_fixtures::extend(&mut extended);
        if let Some(before) = extended.get_mut("before") {
            before["later"] = json!(1);
        }
        let result = readers::detail_lenient(&extended.to_string());
        assert!(result.is_ok(), "{}: {result:?}", extended["entry"]["path"]);
        assert_eq!(serde_json::to_value(result.unwrap()).unwrap(), expected);
    }
}

#[test]
fn lenient_detail_keeps_rows_that_differ_only_in_an_unknown_field() {
    let mut value = reader_fixtures::detail("components/action");
    let row = value["workspace"]["usedBy"][0].clone();
    let mut extended = row.clone();
    extended["later"] = json!(1);
    value["workspace"]["usedBy"] = json!([row, extended]);
    let actual = readers::detail_lenient(&value.to_string())
        .unwrap()
        .workspace
        .unwrap()
        .used_by;
    assert_eq!(serde_json::to_value(actual).unwrap(), json!([row, row]));
}

#[test]
fn lenient_detail_rejects_invalid_usage_row_keys_and_counts() {
    let value = reader_fixtures::detail("components/action");
    for (field, invalid) in reader_fixtures::invalid_usage_row_fields() {
        let mut invalid_detail = value.clone();
        invalid_detail["workspace"]["affected"][0][field] = invalid;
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
        "/entry",
        "/details",
        "/controls/label",
        "/controls/tone/options/0",
        "/before",
        "/views/0/usage",
        "/views/0/usage/instances/0",
        "/views/0/usage/instances/0/source",
        "/views/0/resourceEvidence/rules/0/owner",
        "/reasons/0",
        "/workspace",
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
    value["props"]["extra"] = json!(["boolean", true]);
    assert!(matches!(
        readers::detail_lenient(&value.to_string()),
        Err(ReadError::Contract {
            message: ContractViolation::PropsSchema,
            ..
        })
    ));
    let mut value = reader_fixtures::detail("product/browse/home");
    value["views"][0]["usage"]["instances"][0]["props"]["constructor"] = json!(["null"]);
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
    value["schemaVersion"] = json!(8);
    value["token"] = Value::Null;
    assert!(matches!(
        readers::index_lenient(&value.to_string()),
        Err(ReadError::Version { expected: 10, .. })
    ));
}
