//! The element map reader's version and decoding contract.

use super::{ElementMapV1, ElementRow, read};
use crate::readers::ReadError;

#[test]
fn reads_a_version_one_map_from_bytes() {
    let bytes = br#"{"count":1,"regions":[],"rows":[[0,0,null,null,null,null,null,4116459851]],"schemaVersion":1,"strings":["p"],"tagChecksum":2974740797}"#;
    let decoded = read(bytes);
    assert_eq!(
        decoded.as_ref().ok(),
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

#[test]
fn preserves_inconsistent_current_version_records() {
    let bytes = br#"{"count":5,"regions":[],"rows":[[9,0,1,5,8,7,null,0]],"schemaVersion":1,"strings":[],"tagChecksum":0,"extra":true}"#;
    let decoded = read(bytes);
    assert_eq!(
        decoded.as_ref().ok(),
        Some(&ElementMapV1 {
            schema_version: 1,
            count: 5,
            tag_checksum: 0,
            strings: vec![],
            regions: vec![],
            rows: vec![ElementRow(
                9,
                0,
                Some(1),
                Some(5),
                Some(8),
                Some(7),
                None,
                0
            )],
        }),
        "{decoded:?}"
    );
}
