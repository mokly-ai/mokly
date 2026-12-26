//! Canonical application path regression coverage.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use crate::app_paths::{
    DASHBOARD, EMAIL_CALLBACK, GITHUB_CALLBACK, GITHUB_INSTALL, GOOGLE_CALLBACK, SIGN_IN, SIGN_UP,
    branch, invitation_acceptance, on_origin, project, publication, pull_request, screen,
    workspace, workspace_billing,
};
use crate::ids::{MemberId, OrganizationId, PublicationId};
use crate::validation::{self, return_to};
use serde::Deserialize;
use uuid::Uuid;

#[test]
fn paths_use_root_slug_addresses_and_join_an_origin() {
    for path in [
        SIGN_IN,
        SIGN_UP,
        EMAIL_CALLBACK,
        GITHUB_CALLBACK,
        GITHUB_INSTALL,
        GOOGLE_CALLBACK,
        DASHBOARD,
    ] {
        assert!(path.starts_with('/'), "{path}");
        assert!(!path.starts_with("/app/"), "{path}");
    }
    assert_eq!(
        on_origin("https://example.com", GITHUB_CALLBACK),
        "https://example.com/auth/github/callback"
    );
    assert_eq!(
        on_origin("https://example.com", GOOGLE_CALLBACK),
        "https://example.com/auth/google/callback"
    );
    assert_eq!(
        invitation_acceptance(
            OrganizationId(Uuid::from_u128(1)),
            MemberId(Uuid::from_u128(2))
        ),
        "/workspaces/00000000-0000-0000-0000-000000000001/invitations/00000000-0000-0000-0000-000000000002/accept"
    );
    let workspace_slug = "mokly".parse().unwrap();
    let project_slug = "cloud".parse().unwrap();
    let publication_id = PublicationId(Uuid::from_u128(2));
    assert_eq!(workspace(&workspace_slug), "/mokly/-");
    assert_eq!(
        workspace_billing(&workspace_slug),
        "/mokly/-/settings/billing"
    );
    assert_eq!(project(&workspace_slug, &project_slug), "/mokly/cloud");
    assert_eq!(
        publication(&workspace_slug, &project_slug, publication_id),
        "/mokly/cloud/publications/00000000-0000-0000-0000-000000000002"
    );
    assert_eq!(
        pull_request(&workspace_slug, &project_slug, 17),
        "/mokly/cloud/pull-requests/17"
    );
}

/// One branch and one screen, with the addresses that every writer gives them.
#[derive(Deserialize)]
struct BranchCase {
    branch: String,
    address: String,
    screen: String,
}

#[test]
fn branch_and_screen_addresses_match_the_shared_cases() {
    let cases: Vec<BranchCase> =
        serde_json::from_str(include_str!("../../../../fixtures/branch-addresses.json")).unwrap();
    let workspace = "acme".parse().unwrap();
    let project = "web".parse().unwrap();
    for case in cases {
        assert!(validation::branch(&case.branch), "{}", case.branch);
        let address = branch(&workspace, &project, &case.branch);
        assert_eq!(address, case.address, "{}", case.branch);
        let screen = screen(&address, "app/Home_1");
        assert_eq!(screen, case.screen, "{}", case.branch);
        // Signing in returns the reader to the same address.
        assert_eq!(return_to(Some(&screen)), screen, "{}", case.branch);
    }
}

#[test]
fn a_name_that_no_path_can_hold_stays_in_the_query() {
    let workspace = "acme".parse().unwrap();
    let project = "web".parse().unwrap();
    for (name, value) in [
        ("design/~/draft", "design%2F%7E%2Fdraft"),
        ("a//b", "a%2F%2Fb"),
        ("a/", "a%2F"),
        ("a/../b", "a%2F..%2Fb"),
        ("a~b", "a%7Eb"),
        ("a b", "a+b"),
        ("what?", "what%3F"),
        ("v1:next", "v1%3Anext"),
        ("a\\b", "a%5Cb"),
        ("a^*[b", "a%5E*%5Bb"),
    ] {
        let address = branch(&workspace, &project, name);
        assert_eq!(address, format!("/acme/web/branches?branch={value}"));
        assert_eq!(return_to(Some(&address)), address);
        assert_eq!(
            screen(&address, "app/home"),
            format!("{address}&catalogueScreen=app%2Fhome")
        );
    }
}

#[test]
fn a_screen_that_is_no_entry_path_stays_in_the_query() {
    assert_eq!(
        screen("/acme/web/pull-requests/4", "app/home"),
        "/acme/web/pull-requests/4/~/app/home"
    );
    assert_eq!(
        screen("/acme/web", "x&view=browse/#)"),
        "/acme/web?catalogueScreen=x%26view%3Dbrowse%2F%23%29"
    );
}
