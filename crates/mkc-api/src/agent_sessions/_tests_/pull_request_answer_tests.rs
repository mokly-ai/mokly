//! The answers of Open pull request after its checks, when the token source
//! gives no token or GitHub refuses, and its answer without the parts that it
//! needs. With those parts and no token double, it sends the gateway's token.

use std::sync::Arc;

use chrono::Utc;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::Error;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::json;
use uuid::Uuid;

use crate::github_token_source::GitHubTokenError;

use super::pull_request_doubles::{Doubles, opened};
use super::pull_request_refusal_tests::{refused, with_body};
use super::pull_request_support::{
    ALL, Parts, fixture, keep_grant, keep_grant_in, keep_sealed_grant,
};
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
async fn open_pull_request_needs_the_github_settings_and_the_gateway_whose_token_it_sends() {
    let doubles = Arc::new(Doubles::default());
    let parts = |github, gateway, token_double| Parts {
        github,
        gateway,
        token_double,
    };
    let path = pull_request_of(PROJECT, &json!(Uuid::nil()));
    let unavailable = [
        ("no GitHub settings", parts(false, true, true)),
        ("no gateway", parts(true, false, true)),
    ];
    for (case, parts) in unavailable {
        let Some(fixture) = fixture(&doubles, parts) else {
            return;
        };
        let press = with_body(None, &path);
        refused(&fixture, case, press, 503, "operation-unavailable").await;
    }
    let Some(fixture) = fixture(&doubles, parts(true, true, false)) else {
        return;
    };
    let case = "the GitHub settings and the gateway";
    let press = with_body(None, &path);
    refused(&fixture, case, press, 401, "unauthenticated").await;

    keep_sealed_grant(&fixture, Reader::Member, "ghu_kept");
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First message")
        .await;
    doubles.github(opened(7));
    let press = action(Reader::Member, &pull_request_path(&created));
    fixture.response(press, 201).await;

    let tokens: Vec<_> = doubles
        .sent()
        .into_iter()
        .map(|(token, _, _)| token)
        .collect();
    assert_eq!(tokens, ["ghu_kept"]);
}
