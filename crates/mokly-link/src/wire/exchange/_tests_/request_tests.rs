//! Exchange request shape, field grammar, and version dispatch.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use mokly_model::output::repository::Repository;
use serde_json::{Value, json};

use crate::wire::{Branch, CliVersion};

use super::{ConnectCode, ExchangeRequest, Platform, RequestError};

const REQUEST: &str = concat!(
    r#"{"code":"code_12-A","linkVersion":1,"moklyVersion":"0.14.0-rc.1+test","platform":"linux","#,
    r#""machineLabel":"Build machine","checkoutId":"0123456789abcdef","#,
    r#""repository":{"host":"git.example","owner":"team/tools","name":"screens"},"#,
    r#""configPath":"ui/mokly.config.json","branch":null,"headSha":"0123456789abcdef0123456789abcdef01234567"}"#
);

pub(super) fn request() -> ExchangeRequest {
    ExchangeRequest {
        code: ConnectCode::new("code_12-A").unwrap(),
        link_version: 1,
        mokly_version: CliVersion::new("0.14.0-rc.1+test").unwrap(),
        platform: Platform::Linux,
        machine_label: "Build machine".into(),
        checkout_id: "0123456789abcdef".into(),
        repository: Repository {
            host: "git.example".into(),
            owner: "team/tools".into(),
            name: "screens".into(),
        },
        config_path: "ui/mokly.config.json".into(),
        branch: None,
        head_sha: "0123456789abcdef0123456789abcdef01234567".into(),
    }
}

#[test]
fn encodes_and_parses_the_ten_request_fields() {
    let request = request();
    assert_eq!(serde_json::to_string(&request).unwrap(), REQUEST);
    assert_eq!(ExchangeRequest::parse(REQUEST.as_bytes()), Ok(request));

    let mut value: Value = serde_json::from_str(REQUEST).unwrap();
    value["branch"] = json!("topic/preview");
    value["headSha"] = json!("a".repeat(64));
    value["platform"] = json!("macos");
    value["moklyVersion"] = json!("18446744073709551616.0.9+01");
    let parsed = ExchangeRequest::parse(value.to_string().as_bytes()).unwrap();
    assert_eq!(
        parsed.branch.as_ref().map(Branch::as_str),
        Some("topic/preview")
    );
    assert_eq!(parsed.platform, Platform::Macos);
    assert_eq!(serde_json::to_value(parsed).unwrap(), value);
}

#[test]
fn names_invalid_missing_extra_and_repeated_request_fields() {
    for (case, field, value) in [
        ("empty code", "code", json!("")),
        ("long code", "code", json!("a".repeat(257))),
        ("code punctuation", "code", json!("aaa/")),
        ("zero version", "linkVersion", json!(0)),
        ("negative version", "linkVersion", json!(-1)),
        ("fractional version", "linkVersion", json!(1.0)),
        ("string version", "linkVersion", json!("1")),
        ("noncanonical SemVer", "moklyVersion", json!("01.0.0")),
        (
            "long SemVer",
            "moklyVersion",
            json!(format!("0.0.0+{}", "a".repeat(250))),
        ),
        ("bad platform", "platform", json!("windows")),
        ("map platform", "platform", json!({"linux":null})),
        (
            "array repository",
            "repository",
            json!(["git.example", "team", "screens"]),
        ),
        ("empty label", "machineLabel", json!("")),
        ("long UTF-8 label", "machineLabel", json!("é".repeat(51))),
        ("label control", "machineLabel", json!("machine\tlabel")),
        (
            "uppercase checkout ID",
            "checkoutId",
            json!("0123456789ABCDEF"),
        ),
        ("short checkout ID", "checkoutId", json!("abcd")),
        (
            "bad repository",
            "repository",
            json!({"host":"git.example","owner":"../team","name":"screens"}),
        ),
        (
            "extra repository key",
            "repository",
            json!({"host":"git.example","owner":"team","name":"screens","url":"x"}),
        ),
        ("absolute path", "configPath", json!("/mokly.config.json")),
        ("empty branch", "branch", json!("")),
        ("long branch", "branch", json!("x".repeat(256))),
        ("branch control", "branch", json!("topic\nnext")),
        ("numeric branch", "branch", json!(1)),
        ("short commit", "headSha", json!("abcd")),
        ("uppercase commit", "headSha", json!("A".repeat(40))),
    ] {
        let mut body: Value = serde_json::from_str(REQUEST).unwrap();
        body[field] = value;
        assert_eq!(
            ExchangeRequest::parse(body.to_string().as_bytes()),
            Err(RequestError::InvalidField { field }),
            "{case}"
        );
    }

    for field in ["linkVersion", "code", "branch", "headSha"] {
        let mut body: Value = serde_json::from_str(REQUEST).unwrap();
        body.as_object_mut().unwrap().remove(field);
        assert_eq!(
            ExchangeRequest::parse(body.to_string().as_bytes()),
            Err(RequestError::MissingField { field }),
        );
    }

    let extra = REQUEST.replace(r#""branch":null"#, r#""branch":null,"extra":false"#);
    assert_eq!(
        ExchangeRequest::parse(extra.as_bytes()),
        Err(RequestError::UnknownField {
            field: "extra".into()
        })
    );
    let duplicate = REQUEST.replace(r#""branch":null"#, r#""branch":null,"branch":"other""#);
    assert_eq!(
        ExchangeRequest::parse(duplicate.as_bytes()),
        Err(RequestError::DuplicateField { field: "branch" })
    );
    let duplicate = REQUEST.replace(
        r#""owner":"team/tools""#,
        r#""owner":"team/tools","owner":"other""#,
    );
    assert_eq!(
        ExchangeRequest::parse(duplicate.as_bytes()),
        Err(RequestError::InvalidField {
            field: "repository"
        })
    );
    assert_eq!(ExchangeRequest::parse(b"["), Err(RequestError::InvalidJson));

    let mut machine_request = request();
    machine_request.head_sha = "not-a-commit".into();
    assert_eq!(
        machine_request.validate(),
        Err(RequestError::InvalidField { field: "headSha" })
    );
}

#[test]
fn reports_unsupported_version_before_version_one_fields() {
    for body in [
        r#"{"linkVersion":2,"extra":true}"#,
        r#"{"linkVersion":4294967296,"code":null}"#,
        r#"{"linkVersion":12345678901234567890123456789012345678901234567890}"#,
    ] {
        assert_eq!(
            ExchangeRequest::parse(body.as_bytes()),
            Err(RequestError::UnsupportedVersion),
            "{body}"
        );
    }
}
