//! Input and redirect regression cases.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use serde::Deserialize;

use crate::validation::{branch, config_path, email, name, repository, return_to};

#[derive(Deserialize)]
struct ReturnToFixture {
    accepted: Vec<AcceptedReturnTo>,
    rejected: Vec<Option<String>>,
}

#[derive(Deserialize)]
struct AcceptedReturnTo {
    input: String,
    output: String,
}

#[test]
fn normalizes_product_inputs() {
    assert_eq!(
        email(" Person@Example.com ").as_deref(),
        Some("person@example.com")
    );
    assert_eq!(name(" Work ").as_deref(), Some("Work"));
    assert!(repository("mokly-ai/mokly"));
    assert!(config_path("docs/mokly.config.json"));
    for value in [
        "a,b@example.com",
        "a\nb@example.com",
        "a@@example.com",
        "a@localhost",
    ] {
        assert!(email(value).is_none(), "{value}");
    }
    for value in [
        "/mokly.json",
        "../mokly.json",
        "a/../b.json",
        "C:\\mokly.json",
        "a//b.json",
        "a.js",
        "mokly.config.ts",
    ] {
        assert!(!config_path(value), "{value}");
    }
    assert!(name(&"x".repeat(81)).is_none());
    assert!(!repository("../repo"));
}

#[test]
fn validates_git_branch_names() {
    for value in ["main", "feature/cloud-builds", "build's-branch"] {
        assert!(branch(value), "{value:?}");
    }
    for value in [
        "-option",
        "",
        "HEAD..main",
        "a@{b",
        "a b",
        "a\nb",
        "a//b",
        "a.lock",
        ".main",
        "a.",
        "@",
        "a\\b",
    ] {
        assert!(!branch(value), "{value:?}");
    }
}

#[test]
fn limits_git_branch_to_255_utf8_bytes() {
    let at_limit = "é".repeat(127) + "a";
    assert!(branch(&at_limit));
    assert!(!branch(&(at_limit + "a")));
}

#[test]
fn return_destination_rejects_redirect_and_credential_tricks() {
    let fixture: ReturnToFixture =
        serde_json::from_str(include_str!("fixtures/return_to_cases.json")).unwrap();
    for case in fixture.accepted {
        assert_eq!(return_to(Some(&case.input)), case.output, "{}", case.input);
    }
    for value in fixture.rejected {
        assert_eq!(return_to(value.as_deref()), "/dashboard", "{value:?}");
    }
}
