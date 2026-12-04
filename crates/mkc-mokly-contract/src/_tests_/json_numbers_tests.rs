//! JSON number spellings preserve JavaScript integer semantics at the seam.

use crate::error::{ArtifactKind, Error};
use crate::index::CatalogueIndex;
use crate::inventory::Inventory;
use crate::limits::Limits;
use crate::manifest::UploadManifest;

#[test]
fn integral_json_numbers_accept_decimal_and_exponent_spellings() {
    assert!(Inventory::parse(br#"{"schemaVersion":3.0,"files":[]}"#, Limits::default()).is_ok());
    let manifest = include_str!("../../fixtures/mokly-upload.json");
    let manifest = edit(manifest, "\"schemaVersion\":3,", "\"schemaVersion\":3e0,");
    let manifest = edit(&manifest, "\"pullRequest\":null", "\"pullRequest\":2.0");
    assert!(UploadManifest::parse(manifest.as_bytes(), Limits::default()).is_ok());
    let index = include_str!("../../fixtures/index-v10.json");
    let index = edit(index, "\"schemaVersion\":10,", "\"schemaVersion\":10.0,");
    assert!(CatalogueIndex::parse(index.as_bytes(), Limits::default()).is_ok());
}

/// Replace the one occurrence of `from`, so that a fixture layout change cannot skip the edit.
fn edit(text: &str, from: &str, to: &str) -> String {
    assert_eq!(text.matches(from).count(), 1, "{from}");
    text.replace(from, to)
}

#[test]
fn fractional_and_negative_integer_fields_are_rejected() {
    for value in ["1.5", "-1", "1e100"] {
        let bytes = format!("{{\"schemaVersion\":{value},\"files\":[]}}");
        assert!(Inventory::parse(bytes.as_bytes(), Limits::default()).is_err());
    }
}

#[test]
fn every_artifact_reports_unsupported_versions_as_426() {
    let bytes = br#"{"schemaVersion":99,"futureBody":[]}"#;
    let limits = Limits::default();
    for error in [
        UploadManifest::parse(bytes, limits).unwrap_err(),
        Inventory::parse(bytes, limits).unwrap_err(),
        CatalogueIndex::parse(bytes, limits).unwrap_err(),
    ] {
        assert_eq!(error.status_code(), 426);
        assert_eq!(error.code(), "upload-unsupported-version");
    }
}

#[test]
fn every_present_wrong_version_keeps_its_artifact_kind() {
    for (value, expected_version) in [
        ("1", Some(1)),
        ("4", Some(4)),
        ("5", Some(5)),
        ("99", Some(99)),
        ("7.0", Some(7)),
        ("7e0", Some(7)),
        ("18446744073709551615", Some(18_446_744_073_709_551_615)),
        ("9007199254740992.0", None),
        ("-1", None),
        ("4.5", None),
        ("null", None),
        ("true", None),
        ("\"current\"", None),
        ("\"3\"", None),
        ("[]", None),
        ("{}", None),
        (r#"{"$serde_json::private::RawValue":"7"}"#, None),
    ] {
        let bytes = format!("{{\"schemaVersion\":{value},\"futureBody\":null}}");
        for (error, expected) in [
            (
                UploadManifest::parse(bytes.as_bytes(), Limits::default()).unwrap_err(),
                ArtifactKind::Envelope,
            ),
            (
                Inventory::parse(bytes.as_bytes(), Limits::default()).unwrap_err(),
                ArtifactKind::Inventory,
            ),
            (
                CatalogueIndex::parse(bytes.as_bytes(), Limits::default()).unwrap_err(),
                ArtifactKind::Index,
            ),
        ] {
            assert!(
                matches!(
                    error,
                    Error::UnsupportedVersion { artifact, version }
                        if artifact == expected && version == expected_version
                ),
                "{value}: {error:?}"
            );
            assert_eq!(error.status_code(), 426);
        }
    }
}
