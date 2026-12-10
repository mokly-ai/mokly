//! The shared encoder warns above half the file limit and refuses an oversized build family.

use std::cell::RefCell;

use mokly_model::detail_encoding::{EncodeError, FamilyOutput, family};

use super::family::screen;

#[test]
fn build_and_serve_warn_for_a_family_over_half_the_limit() {
    let mut detail = screen("nested/above-half");
    detail.details.description = "x".repeat(32 * 1024 * 1024);
    for output in [FamilyOutput::Build, FamilyOutput::Serve] {
        let warnings = RefCell::new(Vec::new());
        let encoded = family(&[&detail], output, &|parent| {
            warnings.borrow_mut().push(parent.path.clone())
        })
        .unwrap();
        assert_eq!(warnings.into_inner(), ["nested/above-half"]);
        assert!(encoded.bytes.len() > 32 * 1024 * 1024);
    }
}

#[test]
fn build_refuses_an_oversized_family_with_its_path_and_recovery() {
    let mut detail = screen("nested/above-limit");
    detail.details.description = "x".repeat(64 * 1024 * 1024);
    let result = family(&[&detail], FamilyOutput::Build, &|_| {});
    assert!(
        matches!(&result, Err(EncodeError::TooLarge { path }) if path == "nested/above-limit"),
        "expected the build ceiling error, got {}",
        result
            .as_ref()
            .err()
            .map(ToString::to_string)
            .unwrap_or_else(|| "success".into())
    );
    assert_eq!(
        result.unwrap_err().to_string(),
        "Family \"nested/above-limit\" exceeds the 64 MiB detail file limit. Move variants to another entry, or pass less nested data."
    );
    let warnings = RefCell::new(Vec::new());
    let served = family(&[&detail], FamilyOutput::Serve, &|parent| {
        warnings.borrow_mut().push(parent.path.clone())
    })
    .unwrap();
    assert_eq!(warnings.into_inner(), ["nested/above-limit"]);
    assert!(served.bytes.len() > 64 * 1024 * 1024);
}
