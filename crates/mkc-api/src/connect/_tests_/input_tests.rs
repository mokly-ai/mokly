//! Literal JSON cases for the exchange body checks that come before admission.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, json};

use super::error::Error;
use super::input::Body;

const BODY: &str = r#"{
    "code":"A_bc-123",
    "linkVersion":1,
    "moklyVersion":"1.2.3-rc.1+linux",
    "platform":"linux",
    "machineLabel":"Machine",
    "checkoutId":"0123456789abcdef",
    "repository":{"host":"git.example.com","owner":"acme/group","name":"widgets"},
    "configPath":"app/config",
    "branch":"topic/work",
    "headSha":"0123456789abcdef0123456789abcdef01234567"
}"#;

#[derive(Debug, PartialEq, Eq)]
enum Expected {
    Accepted,
    InvalidInput,
    OtherVersion,
    OtherFailure,
}

fn outcome(body: &str) -> Expected {
    match Body::read(body.as_bytes()) {
        Ok(Body::Current(_)) => Expected::Accepted,
        Ok(Body::OtherVersion) => Expected::OtherVersion,
        Err(Error::InvalidInput) => Expected::InvalidInput,
        Err(_) => Expected::OtherFailure,
    }
}

#[test]
fn exchange_body_matches_the_object_and_field_grammar() {
    let shapes = [
        ("valid object", BODY.to_owned(), Expected::Accepted),
        ("missing field", BODY.replace(r#""platform":"linux","#, ""), Expected::InvalidInput),
        ("missing branch", BODY.replace(r#""branch":"topic/work","#, ""), Expected::InvalidInput),
        ("extra field", BODY.replace(r#""branch":"#, r#""extra":1,"branch":"#), Expected::InvalidInput),
        ("duplicate key", BODY.replace(r#""code":"#, r#""code":"again","code":"#), Expected::InvalidInput),
        ("extra repository field", BODY.replace(r#"{"host":"#, r#"{"extra":true,"host":"#), Expected::InvalidInput),
        ("duplicate repository key", BODY.replace(r#"{"host":"#, r#"{"host":"github.com","host":"#), Expected::InvalidInput),
        ("positional body", r#"["A_bc-123",1,"1.2.3","linux","Machine","0123456789abcdef",{"host":"git.example.com","owner":"acme","name":"widgets"},"app/config","topic/work","0123456789abcdef0123456789abcdef01234567"]"#.into(), Expected::InvalidInput),
        ("second JSON value", format!("{BODY} null"), Expected::InvalidInput),
        (
            "link version above the u64 range",
            BODY.replace(r#""linkVersion":1"#, r#""linkVersion":18446744073709551616"#),
            Expected::OtherVersion,
        ),
    ];
    for (name, body, expected) in shapes {
        assert_eq!(outcome(&body), expected, "{name}");
    }

    let invalid = [
        ("empty code", "/code", json!("")),
        ("padded code", "/code", json!("A_bc=")),
        ("257-character code", "/code", json!("a".repeat(257))),
        ("zero link version", "/linkVersion", json!(0)),
        ("negative link version", "/linkVersion", json!(-1)),
        ("fractional link version", "/linkVersion", json!(1.5)),
        ("string link version", "/linkVersion", json!("1")),
        ("boolean link version", "/linkVersion", json!(true)),
        ("invalid SemVer", "/moklyVersion", json!("1.2")),
        (
            "oversized SemVer",
            "/moklyVersion",
            json!(format!("1.2.3+{}", "a".repeat(250))),
        ),
        ("unknown platform", "/platform", json!("windows")),
        ("map platform", "/platform", json!({"linux": null})),
        ("empty label", "/machineLabel", json!("")),
        ("102-byte label", "/machineLabel", json!("é".repeat(51))),
        ("label control", "/machineLabel", json!("machine\u{0085}")),
        ("short checkout ID", "/checkoutId", json!("0123456789abcde")),
        (
            "uppercase checkout ID",
            "/checkoutId",
            json!("0123456789abcdeF"),
        ),
        (
            "positional repository",
            "/repository",
            json!(["git.example.com", "acme", "widgets"]),
        ),
        ("empty host label", "/repository/host", json!("git..com")),
        (
            "long host label",
            "/repository/host",
            json!(format!("{}.com", "a".repeat(64))),
        ),
        (
            "long host",
            "/repository/host",
            json!(vec!["a".repeat(63); 4].join(".")),
        ),
        (
            "uppercase host",
            "/repository/host",
            json!("Git.example.com"),
        ),
        (
            "leading hostname hyphen",
            "/repository/host",
            json!("-git.example.com"),
        ),
        (
            "trailing hostname hyphen",
            "/repository/host",
            json!("git-.example.com"),
        ),
        (
            "hostname punctuation",
            "/repository/host",
            json!("git_hub.com"),
        ),
        (
            "missing owner segment",
            "/repository/owner",
            json!("acme//group"),
        ),
        (
            "dot owner segment",
            "/repository/owner",
            json!("acme/../group"),
        ),
        ("long owner", "/repository/owner", json!("a".repeat(256))),
        (
            "owner punctuation",
            "/repository/owner",
            json!("acme group"),
        ),
        (
            "multiple name segments",
            "/repository/name",
            json!("acme/widgets"),
        ),
        ("dot name", "/repository/name", json!(".")),
        ("long name", "/repository/name", json!("a".repeat(256))),
        ("empty path", "/configPath", json!("")),
        ("long path", "/configPath", json!("é".repeat(513))),
        ("control in path", "/configPath", json!("app/config\n")),
        ("backslash in path", "/configPath", json!("app\\config")),
        ("colon in path", "/configPath", json!("a:b/config")),
        ("empty path segment", "/configPath", json!("app//config")),
        ("dot path segment", "/configPath", json!("app/./config")),
        ("parent path segment", "/configPath", json!("app/../config")),
        ("empty branch", "/branch", json!("")),
        ("long branch", "/branch", json!("é".repeat(128))),
        ("control in branch", "/branch", json!("topic\nwork")),
        (
            "wrong length head SHA",
            "/headSha",
            json!("0123456789abcdef0123456789abcdef012345678"),
        ),
        (
            "uppercase head SHA",
            "/headSha",
            json!("0123456789abcdef0123456789abcdef0123456A"),
        ),
    ];
    let valid = [
        ("256-character code", "/code", json!("a".repeat(256))),
        (
            "SemVer above the u64 range",
            "/moklyVersion",
            json!("18446744073709551616.0.9"),
        ),
        ("macOS platform", "/platform", json!("macos")),
        ("100-byte label", "/machineLabel", json!("é".repeat(50))),
        (
            "65-segment config path accepted",
            "/configPath",
            json!(["x"; 65].join("/")),
        ),
        ("detached branch", "/branch", Value::Null),
        (
            "64-character head SHA",
            "/headSha",
            json!("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
        ),
    ];
    let other_version = [
        ("future link version", "/linkVersion", json!(2)),
        (
            "largest link version",
            "/linkVersion",
            json!(18446744073709551615_u64),
        ),
    ];
    for (fields, expected) in [
        (invalid.as_slice(), Expected::InvalidInput),
        (valid.as_slice(), Expected::Accepted),
        (other_version.as_slice(), Expected::OtherVersion),
    ] {
        for (name, pointer, value) in fields {
            let mut body: Value = serde_json::from_str(BODY).unwrap();
            *body.pointer_mut(pointer).unwrap() = value.clone();
            assert_eq!(outcome(&body.to_string()), expected, "{name}");
        }
    }
}
