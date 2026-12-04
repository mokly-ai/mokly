//! The element map reader's version, shape, and validity contract.

use std::collections::BTreeMap;

use serde::Deserialize;
use serde_json::Value;

use crate::output::validation::FILE_LIMIT;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::versions::ELEMENT_MAP;

use super::{
    CheckedElementMap, ElementMapV1, ElementRow, FNV1A_HASHED_BYTES, FNV1A_OFFSET_BASIS,
    LookupBudget, extend_tag_checksum, read, tag_digest,
};

#[test]
fn reads_a_version_one_map_from_bytes() {
    let bytes = br#"{"count":1,"regions":[],"rows":[[0,0,null,null,null,null,null,4116459851]],"schemaVersion":1,"strings":["p"],"tagChecksum":3868978380}"#;
    let decoded = read(bytes, &mut LookupBudget::new());
    assert_eq!(
        decoded.as_ref().ok().map(CheckedElementMap::as_map),
        Some(&ElementMapV1 {
            schema_version: 1,
            count: 1,
            tag_checksum: 3_868_978_380,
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
    for (version, received) in [
        ("2", Some(2)),
        ("2.0", Some(2)),
        ("9007199254740991.0", Some(9_007_199_254_740_991)),
        ("9007199254740992", None),
        ("1.5", None),
        ("1e400", None),
    ] {
        let text = format!(r#"{{"count":1e400,"rows":false,"schemaVersion":{version}}}"#);
        let decoded = read(text.as_bytes(), &mut LookupBudget::new());
        assert!(
            matches!(
                decoded,
                Err(ReadError::Version {
                    boundary: "element map",
                    expected: 1,
                    received: actual,
                }) if actual == received
            ),
            "schemaVersion {version}: {decoded:?}"
        );
    }
}

#[test]
fn read_hashes_a_shared_tag_once_for_repeated_rows() {
    let [short, long] = [1, 4097].map(|len| {
        let strings = vec!["p".repeat(len), "i".repeat(len), "c".repeat(len)];
        let digest = tag_digest(&strings[0]);
        let rows = vec![ElementRow(0, 0, None, None, Some(1), Some(2), None, 0); 128];
        let tag_checksum = rows.iter().fold(FNV1A_OFFSET_BASIS, |checksum, _| {
            extend_tag_checksum(checksum, digest)
        });
        let map = ElementMapV1 {
            schema_version: ELEMENT_MAP,
            count: rows.len(),
            tag_checksum,
            strings,
            regions: vec![],
            rows,
        };
        let bytes = map.encode_canonical(FILE_LIMIT).unwrap();

        FNV1A_HASHED_BYTES.set(0);
        read(&bytes, &mut LookupBudget::new()).unwrap();
        FNV1A_HASHED_BYTES.replace(0)
    });
    assert_eq!(long - short, 4096);
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Case {
    name: String,
    rule: Rule,
    text: Option<String>,
    base64: Option<String>,
    expansion: Option<Expansion>,
    expected_numbers: Option<BTreeMap<String, u64>>,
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
    Owner,
    Place,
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
        let bytes = match (case.text, case.base64, case.expansion) {
            (Some(text), None, Some(expansion)) => text
                .replacen("@repeat@", &expansion.text.repeat(expansion.times), 1)
                .into_bytes(),
            (Some(text), None, None) => text.into_bytes(),
            (None, Some(base64), None) => decode_base64(&base64),
            _ => panic!("{} must have one input and can expand only text", case.name),
        };
        let result = read(&bytes, &mut LookupBudget::new());
        if result_rule(&result) != Some(case.rule) {
            failures.push(format!(
                "{} expects {:?}, got {:?}",
                case.name,
                case.rule,
                result.as_ref().map(|_| ())
            ));
        } else if let (Some(expected_numbers), Ok(checked)) = (case.expected_numbers, result) {
            let actual = serde_json::to_value(checked.as_map()).unwrap();
            for (pointer, expected) in expected_numbers {
                let decoded = actual.pointer(&pointer);
                if decoded.and_then(Value::as_u64) != Some(expected) {
                    failures.push(format!(
                        "{} at {pointer} expects {expected}, got {decoded:?}",
                        case.name
                    ));
                }
            }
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
        if let Err(error) = read(bytes, &mut LookupBudget::new()) {
            failures.push(format!("{name} expects Valid, got {error:?}"));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

fn decode_base64(encoded: &str) -> Vec<u8> {
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    let digits = encoded.trim_end_matches('=');
    assert!(encoded.len().is_multiple_of(4) && encoded.len() - digits.len() <= 2);
    let mut bytes = Vec::with_capacity(digits.len() * 3 / 4);
    let mut buffer = 0_u16;
    let mut bits = 0;
    for digit in digits.bytes() {
        let value = ALPHABET
            .iter()
            .position(|&symbol| symbol == digit)
            .expect("invalid base64 digit");
        buffer = (buffer << 6) | value as u16;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            bytes.push((buffer >> bits) as u8);
        }
    }
    assert_eq!(buffer & ((1 << bits) - 1), 0, "invalid base64 padding");
    bytes
}

fn result_rule(result: &Result<CheckedElementMap, ReadError>) -> Option<Rule> {
    match result {
        Ok(_) => Some(Rule::Valid),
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
            ContractViolation::ElementOwner => Some(Rule::Owner),
            ContractViolation::ElementPlace => Some(Rule::Place),
            ContractViolation::ElementSourcePath => Some(Rule::Path),
            _ => None,
        },
        _ => None,
    }
}
