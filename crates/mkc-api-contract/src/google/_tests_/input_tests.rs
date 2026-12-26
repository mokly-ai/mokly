//! Google sign-in inputs decode only the declared JSON object types.

#![allow(clippy::unwrap_used)]

use serde_json::from_str;

use super::{Callback, Start};

#[test]
fn google_start_allows_an_absent_or_string_destination_only() {
    assert_eq!(from_str::<Start>("{}").unwrap().return_to, None);
    assert_eq!(
        from_str::<Start>(r#"{"returnTo":"/dashboard"}"#)
            .unwrap()
            .return_to
            .as_deref(),
        Some("/dashboard")
    );
    for invalid in [
        r#"{"returnTo":null}"#,
        r#"["/dashboard"]"#,
        r#"{"state":"s"}"#,
    ] {
        assert_eq!(
            from_str::<Start>(invalid)
                .err()
                .map(|error| error.classify()),
            Some(serde_json::error::Category::Data),
            "{invalid}"
        );
    }
}

#[test]
fn google_callback_checks_the_object_shape_without_checking_string_formats() {
    let body = from_str::<Callback>(r#"{"code":"","state":"s","codeVerifier":"v"}"#).unwrap();
    assert_eq!(body.code, "");
    assert_eq!(body.state, "s");
    assert_eq!(body.code_verifier, "v");
    for invalid in [
        r#"["c","s","v"]"#,
        r#"{"code":"c","state":"s"}"#,
        r#"{"code":"c","state":"s","codeVerifier":"v","returnTo":"/dashboard"}"#,
    ] {
        assert_eq!(
            from_str::<Callback>(invalid)
                .err()
                .map(|error| error.classify()),
            Some(serde_json::error::Category::Data),
            "{invalid}"
        );
    }
}
