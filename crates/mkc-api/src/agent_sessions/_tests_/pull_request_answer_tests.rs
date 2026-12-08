//! The answers of Open pull request after its checks, when the token source
//! gives no token or GitHub refuses, and its answer without the parts that it
//! needs.

use std::sync::Arc;

use chrono::Utc;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::Error;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::json;
use uuid::Uuid;

use crate::github_token_source::GitHubTokenError;

use super::pull_request_doubles::Doubles;
use super::pull_request_refusal_tests::{refused, with_body};
use super::pull_request_support::{ALL, Parts, fixture, keep_grant, keep_grant_in};
use super::pull_request_tests::{pull_request_of, pull_request_path};
use super::support::{PROJECT, Reader, action, branch, get};

/// A GitHub refusal: its case, its error, and the status and the reason of
/// the answer.
type GitHubRefusal = (&'static str, fn() -> Error, u16, &'static str);

#[tokio::test]
async fn open_pull_request_answers_a_missing_token_and_githubs_refusals() {
    let doubles = Arc::new(Doubles::default());
    let Some(fixture) = fixture(&doubles, ALL) else {
        return;
    };
    keep_grant(&fixture, Reader::Member);
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First message")
        .await;
    let path = pull_request_path(&created);
    let press = || action(Reader::Member, &path);
    let failure = || GitHubTokenError::internal_message("test token failure");
    let denied = "permission-denied";

    doubles.token(move |_| Err(failure()));
    refused(&fixture, "a usable grant", press(), 503, "unavailable").await;
    let store = fixture.store.clone();
    doubles.token(move |grant| {
        let mut mark =
            |queries: &mut dyn Queries| queries.mark_github_token_refused(grant, Utc::now());
        store.transaction(&mut Callback(&mut mark)).unwrap();
        Err(failure())
    });
    refused(&fixture, "a marked grant", press(), 403, denied).await;
    keep_grant(&fixture, Reader::Member);
    let store = fixture.store.clone();
    doubles.token(move |_| {
        keep_grant_in(store.as_ref(), Reader::Member);
        Err(failure())
    });
    refused(&fixture, "a replaced grant", press(), 403, denied).await;

    doubles.token(|_| Ok(Secret::new("ghu_fresh".into())));
    let answers: [GitHubRefusal; 6] = [
        ("a refused token", || Error::Unauthorized, 403, denied),
        ("a forbidden create", || Error::Forbidden, 403, denied),
        (
            "an unknown repository",
            || Error::NotFound,
            404,
            "not-found",
        ),
        (
            "a refused create",
            || Error::Http { status: 422 },
            500,
            "internal-error",
        ),
        (
            "a rate limit",
            || Error::RateLimited { retry_after: 30 },
            429,
            "rate-limited",
        ),
        ("an outage", || Error::Unavailable, 503, "unavailable"),
    ];
    for (case, error, status, reason) in answers {
        doubles.github(move |_| Err(error()));
        refused(&fixture, case, press(), status, reason).await;
    }
    assert_eq!(doubles.sent().len(), 6);
    let path = branch(PROJECT, &created["branch"]["id"]);
    let read = fixture
        .response(get(Some(Reader::Member), &path), 200)
        .await;
    assert_eq!(read["pullRequest"], json!(null));
}

#[tokio::test]
async fn open_pull_request_is_available_only_with_the_github_settings_and_the_gateway() {
    let doubles = Arc::new(Doubles::default());
    let parts = |github, gateway, token_double| Parts {
        github,
        gateway,
        token_double,
    };
    let unavailable = (503, "operation-unavailable");
    let cases = [
        ("no GitHub settings", parts(false, true, true), unavailable),
        ("no gateway", parts(true, false, true), unavailable),
        (
            "the GitHub settings and the gateway",
            parts(true, true, false),
            (401, "unauthenticated"),
        ),
    ];
    let path = pull_request_of(PROJECT, &json!(Uuid::nil()));
    for (case, parts, (status, reason)) in cases {
        let Some(fixture) = fixture(&doubles, parts) else {
            return;
        };
        let press = with_body(None, &path);
        refused(&fixture, case, press, status, reason).await;
    }
}
