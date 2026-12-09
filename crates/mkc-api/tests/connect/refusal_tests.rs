//! Version, code, repository and branch refusals leave stored credentials intact.

use mkc_api::connect::error::Error;
use serde_json::{Value, json};
use uuid::Uuid;

use super::fixture::{Harness, PEER, SANDBOX, body, now, time};

#[test]
fn version_and_code_refusals_precede_checkout_authorization() {
    let Some(db) = Harness::new() else {
        return;
    };
    let mut unknown = body("unknown");
    unknown["linkVersion"] = 2.into();
    let result = db.exchange_at(21, now(), &unknown, PEER);
    assert!(
        matches!(result, Err(Error::UnsupportedLinkVersion)),
        "{:?}",
        result.err()
    );

    unknown["linkVersion"] = 1.into();
    unknown["repository"]["name"] = "other".into();
    let result = db.exchange_at(22, now(), &unknown, PEER);
    assert!(
        matches!(result, Err(Error::CodeRefused)),
        "{:?}",
        result.err()
    );

    let issued = db.start(SANDBOX, 1);
    let valid = body(&issued.code);
    let mut unsupported = valid.clone();
    unsupported["linkVersion"] = 2.into();
    let result = db.exchange_at(23, now(), &unsupported, PEER);
    assert!(
        matches!(result, Err(Error::UnsupportedLinkVersion)),
        "{:?}",
        result.err()
    );
    assert_eq!(db.used_at(&issued.code), None);

    let committed_at = time("2026-12-04T12:00:01Z");
    db.exchange_at(24, committed_at, &valid, PEER).unwrap();
    assert_eq!(db.used_at(&issued.code), Some(committed_at));
}

#[test]
fn expiration_is_exclusive_and_a_refusal_does_not_use_the_code() {
    let Some(db) = Harness::new() else {
        return;
    };
    let issued = db.start(SANDBOX, 1);
    let valid = body(&issued.code);
    let result = db.exchange_at(21, time("2026-12-04T12:10:00Z"), &valid, PEER);
    assert!(
        matches!(result, Err(Error::CodeRefused)),
        "{:?}",
        result.err()
    );
    assert_eq!(db.used_at(&issued.code), None);
    assert_eq!(db.current_link(SANDBOX), None);

    let before_expiry = time("2026-12-04T12:09:59Z");
    let result = db.exchange_at(22, before_expiry, &valid, "192.0.2.7");
    assert_eq!(
        result.ok().map(|grant| grant.host_origin).as_deref(),
        Some("https://app.example.com")
    );
    assert_eq!(db.used_at(&issued.code), Some(before_expiry));
}

#[test]
fn ended_sandbox_refuses_a_new_code_without_replacing_the_link() {
    let Some(db) = Harness::new() else {
        return;
    };
    let first = db.start(SANDBOX, 1);
    let first_link = Uuid::from_u128(21);
    db.exchange_at(21, now(), &body(&first.code), PEER).unwrap();
    let ended = time("2026-12-04T12:02:00Z");
    db.set_link_end(first_link, Some(ended));

    let next = db.start(SANDBOX, 2);
    let valid = body(&next.code);
    let result = db.exchange_at(22, ended, &valid, PEER);
    assert!(
        matches!(result, Err(Error::CodeRefused)),
        "{:?}",
        result.err()
    );
    assert_eq!(db.used_at(&next.code), None);
    let current = db.current_link(SANDBOX).unwrap();
    assert_eq!(
        (current.link_id, current.ended_at),
        (first_link, Some(ended))
    );

    db.set_link_end(first_link, None);
    let committed_at = time("2026-12-04T12:02:01Z");
    db.exchange_at(23, committed_at, &valid, PEER).unwrap();
    assert_eq!(db.used_at(&next.code), Some(committed_at));
}

#[derive(Debug, PartialEq, Eq)]
enum Refusal {
    Project,
    Branch,
    Other,
}

#[test]
fn checkout_mismatches_preserve_code_and_project_check_wins_over_branch() {
    let Some(db) = Harness::new() else {
        return;
    };
    let issued = db.start(SANDBOX, 1);
    let valid = body(&issued.code);
    let refusals = [
        (
            "wrong host",
            "/repository/host",
            json!("git.example.com"),
            Refusal::Project,
        ),
        (
            "wrong owner",
            "/repository/owner",
            json!("other"),
            Refusal::Project,
        ),
        (
            "wrong name",
            "/repository/name",
            json!("other"),
            Refusal::Project,
        ),
        (
            "unresolvable GitHub owner",
            "/repository/owner",
            json!("acme/group"),
            Refusal::Project,
        ),
        (
            "wrong config path",
            "/configPath",
            json!("Demo/mokly.config.json"),
            Refusal::Project,
        ),
        (
            "wrong branch",
            "/branch",
            json!("Topic/work"),
            Refusal::Branch,
        ),
        ("detached branch", "/branch", Value::Null, Refusal::Branch),
        (
            "wrong project and branch",
            "/repository/name",
            json!("other"),
            Refusal::Project,
        ),
    ];
    for (index, (name, field, replacement, expected)) in refusals.into_iter().enumerate() {
        let mut wrong = valid.clone();
        *wrong.pointer_mut(field).unwrap() = replacement;
        if name == "wrong project and branch" {
            wrong["branch"] = "other".into();
        }
        let result = db.exchange_at(21 + index as u128, now(), &wrong, PEER);
        let refusal = match result {
            Err(Error::ProjectMismatch) => Refusal::Project,
            Err(Error::BranchMismatch) => Refusal::Branch,
            _ => Refusal::Other,
        };
        assert_eq!(refusal, expected, "{name}");
        assert_eq!(db.used_at(&issued.code), None, "{name}");
        assert_eq!(db.current_link(SANDBOX), None, "{name}");
    }

    let mut different_case = valid;
    different_case["repository"]["owner"] = "ACME".into();
    different_case["repository"]["name"] = "Widgets".into();
    let committed_at = time("2026-12-04T12:00:01Z");
    let result = db.exchange_at(29, committed_at, &different_case, PEER);
    assert_eq!(
        result.ok().map(|grant| grant.viewer_url).as_deref(),
        Some("https://app.example.com/acme/widgets/branches?branch=topic%2Fwork")
    );
    assert_eq!(db.used_at(&issued.code), Some(committed_at));
}
