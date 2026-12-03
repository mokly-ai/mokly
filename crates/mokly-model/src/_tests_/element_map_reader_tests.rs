//! The element map reader's version, shape, and validity contract.

use serde::Deserialize;

use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

use super::{CheckedElementMap, ElementMapV1, ElementRow, read};

#[test]
fn reads_a_version_one_map_from_bytes() {
    let bytes = br#"{"count":1,"regions":[],"rows":[[0,0,null,null,null,null,null,4116459851]],"schemaVersion":1,"strings":["p"],"tagChecksum":2974740797}"#;
    let decoded = read(bytes);
    assert_eq!(
        decoded.as_ref().ok().map(CheckedElementMap::as_map),
        Some(&ElementMapV1 {
            schema_version: 1,
            count: 1,
            tag_checksum: 2_974_740_797,
            strings: vec!["p".to_owned()],
            regions: vec![],
            rows: vec![ElementRow(
                0,
                0,
                None,
                None,
                None,
                None,
                None,
                4_116_459_851
            )],
        }),
        "{decoded:?}"
    );
}

#[test]
fn returns_a_version_error_before_decoding_payload_fields() {
    let bytes = br#"{"count":1e400,"rows":false,"schemaVersion":2}"#;
    let decoded = read(bytes);
    assert!(
        matches!(
            decoded,
            Err(ReadError::Version {
                boundary: "element map",
                expected: 1,
                received: Some(2),
            })
        ),
        "{decoded:?}"
    );
}

#[derive(Deserialize)]
struct Case {
    name: String,
    rule: Rule,
    text: String,
    expansion: Option<Expansion>,
}

#[derive(Deserialize)]
struct Expansion {
    text: String,
    times: usize,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Rule {
    Version,
    Size,
    Shape,
    Rows,
    Count,
    Checksum,
    Reference,
    Parent,
    Region,
    Placement,
    Path,
    Valid,
}

#[test]
fn shared_corpus_enforces_each_element_map_rule() {
    let cases: Vec<Case> = serde_json::from_str(include_str!(
        "../../../../packages/viewer/tests/fixtures/element-maps/cases.json"
    ))
    .unwrap();
    let mut failures = Vec::new();
    for case in cases {
        let text = match case.expansion {
            Some(expansion) => {
                case.text
                    .replacen("@repeat@", &expansion.text.repeat(expansion.times), 1)
            }
            None => case.text,
        };
        let result = read(text.as_bytes()).map(|_| ());
        if result_rule(&result) != Some(case.rule) {
            failures.push(format!(
                "{} expects {:?}, got {result:?}",
                case.name, case.rule
            ));
        }
    }
    for (name, bytes) in [
        (
            "catalogue-home.json.txt",
            include_bytes!(
                "../../../../packages/viewer/tests/fixtures/element-maps/core/catalogue-home.json.txt"
            )
            .as_slice(),
        ),
        (
            "catalogue-button-disabled.json.txt",
            include_bytes!(
                "../../../../packages/viewer/tests/fixtures/element-maps/core/catalogue-button-disabled.json.txt"
            )
            .as_slice(),
        ),
        (
            "svg-noscript-template.json.txt",
            include_bytes!(
                "../../../../packages/viewer/tests/fixtures/element-maps/core/svg-noscript-template.json.txt"
            )
            .as_slice(),
        ),
    ] {
        if let Err(error) = read(bytes) {
            failures.push(format!("{name} expects Valid, got {error:?}"));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

fn result_rule(result: &Result<(), ReadError>) -> Option<Rule> {
    match result {
        Ok(()) => Some(Rule::Valid),
        Err(ReadError::Version {
            boundary: "element map",
            expected: 1,
            ..
        }) => Some(Rule::Version),
        Err(ReadError::Invalid {
            boundary: "element map",
            ..
        }) => Some(Rule::Shape),
        Err(ReadError::Contract {
            boundary: "element map",
            message,
        }) => match message {
            ContractViolation::ElementMapSize => Some(Rule::Size),
            ContractViolation::ElementShape => Some(Rule::Shape),
            ContractViolation::ElementRows => Some(Rule::Rows),
            ContractViolation::ElementCount => Some(Rule::Count),
            ContractViolation::ElementChecksum => Some(Rule::Checksum),
            ContractViolation::ElementReference => Some(Rule::Reference),
            ContractViolation::ElementParent => Some(Rule::Parent),
            ContractViolation::ElementRegion => Some(Rule::Region),
            ContractViolation::ElementPlacement => Some(Rule::Placement),
            ContractViolation::ElementSourcePath => Some(Rule::Path),
            _ => None,
        },
        _ => None,
    }
}
