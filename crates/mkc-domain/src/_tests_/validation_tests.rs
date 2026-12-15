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
    // Each expected value comes from Git 2.43.0's `git check-ref-format --branch`,
    // run outside a repository.
    for (value, expected) in [
        ("main", true),
        ("feature/cloud-builds", true),
        ("build's-branch", true),
        ("HEAD", false),
        ("@", true),
        ("a./b", true),
        ("a.", false),
        ("a/b.", false),
        ("-option", false),
        ("", false),
        ("HEAD..main", false),
        ("a@{b", false),
        ("@{-1}", false),
        ("a b", false),
        ("a\nb", false),
        ("a\tb", false),
        ("a\u{1f}b", false),
        ("a\u{7f}b", false),
        ("a//b", false),
        ("/a", false),
        ("a/", false),
        ("a.lock", false),
        ("a.lock/b", false),
        ("a.LOCK/b", true),
        ("a.locked", true),
        (".main", false),
        ("a/.b", false),
        ("a\\b", false),
        ("a*b", false),
        ("a~b", false),
        ("a^b", false),
        ("a:b", false),
        ("a?b", false),
        ("a[b", false),
        ("a]b", true),
        ("head", true),
        ("HEAD/x", true),
        ("x/HEAD", true),
        ("FETCH_HEAD", true),
        ("a/-b", true),
        ("@/a", true),
        ("a@b", true),
        ("a{b", true),
        ("é", true),
        ("a\u{85}b", true),
        (".", false),
        ("..", false),
        ("a..", false),
    ] {
        assert_eq!(branch(value), expected, "{value:?}");
    }
    assert!(!branch("a\0b"), "Git arguments cannot contain NUL");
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
