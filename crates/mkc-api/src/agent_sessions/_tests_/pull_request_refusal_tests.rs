//! The refusals of Open pull request before it asks for a token.

use std::sync::Arc;

use axum::body::Body;
use axum::http::{Method, Request, header};
use mkc_store_interface::store::Callback;
use serde_json::json;
use uuid::Uuid;

use super::pull_request_doubles::Doubles;
use super::pull_request_support::{ALL, fixture, keep_grant};
use super::pull_request_tests::{pull_request_of, pull_request_path};
use super::seed::disconnect_installation;
use super::support::{Fixture, OTHER, PROJECT, Reader, action, request};

/// Send `request`, and check the status and the reason of its refusal.
pub(super) async fn refused(
    fixture: &Fixture,
    case: &str,
    request: Request<Body>,
    status: u16,
    reason: &str,
) {
    let (actual, body) = fixture.exchange(request).await;
    assert_eq!(
        (actual, &body["error"]["reason"]),
        (status, &json!(reason)),
        "{case}"
    );
}

/// A press with a JSON body, by `reader` or with no session.
pub(super) fn with_body(reader: Option<Reader>, path: &str) -> Request<Body> {
    request(Method::POST, reader, path, true)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from("{}"))
        .unwrap()
}

#[tokio::test]
async fn open_pull_request_checks_the_reader_the_branch_the_repository_and_the_grant_in_order() {
    let doubles = Arc::new(Doubles::default());
    let Some(fixture) = fixture(&doubles, ALL) else {
        return;
    };
    for reader in [Reader::Member, Reader::Reviewer] {
        keep_grant(&fixture, reader);
    }
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First message")
        .await;
    let other = fixture
        .create_branch(OTHER, Reader::Member, "main", "Other message")
        .await;
    let path = pull_request_path(&created);
    let nil = json!(Uuid::nil());
    let unknown = pull_request_of(PROJECT, &nil);
    let other_branch = pull_request_of(PROJECT, &other["branch"]["id"]);
    let no_session = request(Method::POST, None, &path, true)
        .body(Body::empty())
        .unwrap();
    let no_csrf = request(Method::POST, Some(Reader::Member), &path, false)
        .body(Body::empty())
        .unwrap();
    let query = format!("{path}?draft=true");
    let member = Some(Reader::Member);
    let (denied, missing, invalid) = ("permission-denied", "not-found", "validation-failed");
    let sign_in = "github-sign-in-required";
    let cases = [
        ("no session", no_session, 401, "unauthenticated"),
        ("no CSRF token", no_csrf, 403, "csrf-rejected"),
        ("a body", with_body(member, &path), 400, invalid),
        ("a query", action(Reader::Member, &query), 400, invalid),
        ("an outsider", action(Reader::Outsider, &path), 404, missing),
        ("a reviewer", action(Reader::Reviewer, &path), 403, denied),
        (
            "an unknown branch",
            action(Reader::Member, &unknown),
            404,
            missing,
        ),
        (
            "another project's branch",
            action(Reader::Member, &other_branch),
            404,
            missing,
        ),
        ("no kept grant", action(Reader::Admin, &path), 400, sign_in),
        (
            "an outsider's body",
            with_body(Some(Reader::Outsider), &path),
            400,
            invalid,
        ),
        (
            "a reviewer on an unknown branch",
            action(Reader::Reviewer, &unknown),
            403,
            denied,
        ),
    ];
    for (case, request, status, reason) in cases {
        refused(&fixture, case, request, status, reason).await;
    }
    fixture
        .store
        .transaction(&mut Callback(&mut disconnect_installation))
        .unwrap();
    let without_access = [
        (
            "an unknown branch without repository access",
            action(Reader::Member, &unknown),
            404,
            missing,
        ),
        (
            "no repository access",
            action(Reader::Member, &path),
            403,
            denied,
        ),
    ];
    for (case, request, status, reason) in without_access {
        refused(&fixture, case, request, status, reason).await;
    }
    assert_eq!((doubles.asked(), doubles.sent()), (vec![], vec![]));
}
