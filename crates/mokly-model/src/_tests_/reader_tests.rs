//! Version gates must run before any current-format payload decoding.

use crate::element_map;
use crate::readers::{ReadError, deployment, detail, detail_lenient, index, index_lenient, live};
use crate::versions;

#[test]
fn all_versioned_boundaries_reject_versions_before_payloads() {
    #[derive(Clone, Copy, Debug)]
    enum Reader {
        Index,
        IndexLenient,
        Deployment,
        Detail,
        DetailLenient,
        Live,
        ElementMap,
    }

    impl Reader {
        fn read(self, text: &str) -> Result<(), ReadError> {
            match self {
                Self::Index => index(text).map(|_| ()),
                Self::IndexLenient => index_lenient(text).map(|_| ()),
                Self::Deployment => deployment(text).map(|_| ()),
                Self::Detail => detail(text).map(|_| ()),
                Self::DetailLenient => detail_lenient(text).map(|_| ()),
                Self::Live => live(text).map(|_| ()),
                Self::ElementMap => {
                    element_map::read(text.as_bytes(), &mut element_map::LookupBudget::new())
                        .map(|_| ())
                }
            }
        }
    }
    let readers = [
        ("catalogue index", versions::CATALOGUE_INDEX, Reader::Index),
        (
            "catalogue index",
            versions::CATALOGUE_INDEX,
            Reader::IndexLenient,
        ),
        (
            "deployment file",
            versions::DEPLOYMENT_FILE,
            Reader::Deployment,
        ),
        ("entry detail", versions::ENTRY_DETAIL, Reader::Detail),
        (
            "entry detail",
            versions::ENTRY_DETAIL,
            Reader::DetailLenient,
        ),
        ("live descriptor", versions::LIVE_DESCRIPTOR, Reader::Live),
        ("element map", versions::ELEMENT_MAP, Reader::ElementMap),
    ];
    for (boundary, expected, reader) in readers {
        for version in (0..expected).chain([expected + 1, 999]) {
            let text = format!(
                r#"{{"schemaVersion":{version},"identity":false,"entry":42,"render":null}}"#
            );
            let error = reader.read(&text);
            assert!(
                matches!(
                    error,
                    Err(ReadError::Version { boundary: actual, expected: found, received: Some(received) })
                        if actual == boundary && found == expected && received == u64::from(version)
                ),
                "{reader:?} with {text}: {error:?}"
            );
        }
        for (text, passes_version_gate) in [
            ("{}".to_owned(), false),
            (format!(r#"{{"schemaVersion":"{expected}"}}"#), false),
            (
                format!(r#"{{"schemaVersion":{expected}.0}}"#),
                matches!(reader, Reader::ElementMap),
            ),
        ] {
            let error = reader.read(&text);
            let expected_error = match (&error, passes_version_gate) {
                (
                    Err(ReadError::Invalid {
                        boundary: actual, ..
                    }),
                    true,
                ) => *actual == boundary,
                (
                    Err(ReadError::Version {
                        boundary: actual,
                        expected: found,
                        received: None,
                    }),
                    false,
                ) => *actual == boundary && *found == expected,
                _ => false,
            };
            assert!(expected_error, "{reader:?} with {text}: {error:?}");
        }
    }
}

#[test]
fn deployment_file_gates_and_validates_its_identity() {
    let id = "a".repeat(64);
    let text = format!(r#"{{"schemaVersion":1,"deploymentId":"{id}"}}"#);
    assert_eq!(deployment(&text).unwrap().deployment_id, id);
    assert!(matches!(
        deployment(r#"{"schemaVersion":2,"deploymentId":42}"#),
        Err(ReadError::Version { .. })
    ));
    assert!(matches!(
        deployment(r#"{"schemaVersion":1,"deploymentId":"bad"}"#),
        Err(ReadError::Contract { .. })
    ));
}

#[test]
fn version_errors_print_the_number_without_rust_debug_wrapping() {
    let error = index(r#"{"schemaVersion":6}"#).unwrap_err().to_string();
    assert_eq!(
        error,
        "[mokly-model/version] catalogue index requires schemaVersion 11; received 6"
    );
    let missing = index("{}").unwrap_err().to_string();
    assert!(missing.ends_with("received missing or not an integer"));
}

#[test]
fn live_descriptor_accepts_only_the_typed_current_capability() {
    let text = r#"{"schemaVersion":3,"generation":"abc","render":{"url":"/mokly-viewer/components/render","token":"private"}}"#;
    assert_eq!(live(text).unwrap().generation, "abc");
    assert!(live(&text.replace("/mokly-viewer/components/render", "https://example.com")).is_err());
    assert!(live(&text.replace("\"private\"", "\"\"")).is_err());
    assert!(live(&text.replace("\"generation\"", "\"revision\"")).is_err());
}
