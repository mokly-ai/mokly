//! The gateway's token source gives a kept grant's fresh token over Postgres.

#![allow(clippy::unwrap_used)]

use chrono::{TimeDelta, Utc};
use mkc_github_interface::credentials::Secret;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::agent_sessions::tests::support::Reader;
use crate::github_token_source::GitHubTokenError;

use super::grants::{github_replica, keep_grant, stored_tokens, tokens};
use super::support::gateway_fixture;
use super::token_endpoint::{TokenEndpoint, refreshed};

#[tokio::test]
async fn the_gateway_token_source_refreshes_an_expiring_grant_and_fails_for_an_unknown_one() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let github = TokenEndpoint::start(refreshed());
    let gateway = github_replica(&fixture, &github.origin, None);
    let expiring = tokens(
        "ghu_expiring",
        "ghr_expiring",
        Utc::now() + TimeDelta::seconds(30),
    );
    let grant = keep_grant(&fixture, Reader::Owner, &expiring, Utc::now());

    let token = gateway.github_tokens.github_token(grant).await;
    let unknown = gateway.github_tokens.github_token(Uuid::now_v7()).await;

    assert_eq!(
        token.as_ref().ok().map(Secret::expose),
        Some("ghu_refreshed")
    );
    let stored = stored_tokens(&fixture, grant).unwrap();
    assert_eq!(
        (stored.access_token.expose(), stored.refresh_token.expose()),
        ("ghu_refreshed", "ghr_refreshed")
    );
    assert!(
        matches!(unknown, Err(GitHubTokenError::Internal(_))),
        "{unknown:?}"
    );
    let refreshed: Vec<Value> = github
        .finish()
        .into_iter()
        .map(|refresh| refresh.body["refresh_token"].clone())
        .collect();
    assert_eq!(refreshed, [json!("ghr_expiring")], "refreshed tokens");
}
