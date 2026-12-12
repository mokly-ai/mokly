//! Version, code, sandbox record, repository and branch refusals leave stored credentials
//! intact.

use mkc_api::connect::error::Error;
use mkc_api::connect::service::{ConnectApi, SandboxStart};
use mkc_domain::ids::ProjectId;
use mkc_domain::values::Visibility;
use mkc_store_interface::project::Project;
use serde_json::{Value, json};
use uuid::Uuid;

use super::fixture::{BRANCH, Harness, PEER, PROJECT, SANDBOX, WORKSPACE, body, now, time};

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
fn a_code_whose_sandbox_record_is_missing_ended_or_elsewhere_is_refused() {
    let Some(db) = Harness::new() else {
        return;
    };
    let other_project = ProjectId(Uuid::from_u128(11));
    db.transaction(|queries| {
        queries.insert_project(&Project {
            id: other_project,
            organization_id: WORKSPACE,
            name: "Gadgets".into(),
            slug: "gadgets".parse().unwrap(),
            repository: "Acme/gadgets".into(),
            config_path: "demo/mokly.config.json".into(),
            visibility: Visibility::Private,
            require_approval: false,
            automatic_builds: false,
            version: 1,
        })
    });
    let code = |sequence: u128, sandbox_id: Uuid, project_id: ProjectId, branch: &str| {
        db.service(sequence, now())
            .create_code(&SandboxStart {
                sandbox_id,
                project_id,
                branch: branch.into(),
            })
            .unwrap()
    };
    for (index, (name, issued, repository, branch)) in [
        (
            "no record",
            code(1, Uuid::from_u128(30), PROJECT, BRANCH),
            "widgets",
            BRANCH,
        ),
        (
            "another branch",
            code(2, SANDBOX, PROJECT, "topic/other"),
            "widgets",
            "topic/other",
        ),
        (
            "another project",
            code(3, SANDBOX, other_project, BRANCH),
            "gadgets",
            BRANCH,
        ),
    ]
    .into_iter()
    .enumerate()
    {
        let mut request = body(&issued.code);
        request["repository"]["name"] = repository.into();
        request["branch"] = branch.into();
        let result = db.exchange_at(21 + index as u128, now(), &request, PEER);
        assert!(
            matches!(result, Err(Error::CodeRefused)),
            "{name}: {:?}",
            result.err()
        );
        assert_eq!(db.used_at(&issued.code), None, "{name}");
    }
    assert_eq!(db.stored_links(), []);

    let first = db.start(SANDBOX, 4);
    let first_link = Uuid::from_u128(24);
    db.exchange_at(24, now(), &body(&first.code), PEER).unwrap();
    let next = db.start(SANDBOX, 5);
    let ended = time("2026-12-04T12:02:00Z");
    db.end_record(SANDBOX, ended);
    let result = db.exchange_at(25, ended, &body(&next.code), PEER);
    assert!(
        matches!(result, Err(Error::CodeRefused)),
        "ended record: {:?}",
        result.err()
    );
    assert_eq!(db.used_at(&next.code), None);
    let current = db.current_link(SANDBOX).unwrap();
    assert_eq!(
        (current.link_id, current.ended_at),
        (first_link, None),
        "a refused exchange replaces no link"
    );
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
