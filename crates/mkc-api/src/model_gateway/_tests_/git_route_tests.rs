//! The gateway's Git credential route answers with the starter's grant over Postgres.

#![allow(clippy::unwrap_used)]

use axum::http::StatusCode;
use chrono::{TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_turns;
use mkc_db::schema::github_identity::github_user_tokens;
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::{Value, json};
use tower::ServiceExt;

use crate::agent_sessions::tests::support::{Reader, get};

use super::grants::{
    CLIENT_ID, CLIENT_SECRET, answer, git_request, github_replica, keep_grant, stored_tokens,
    tokens,
};
use super::support::{
    assert_invalid_turn, connect, endpoint, gateway_fixture, start_turn, start_turn_by,
};
use super::token_endpoint::{Refresh, TokenEndpoint};

/// A model login whose upstream no test request reaches.
const UNUSED_UPSTREAM: &str = "http://127.0.0.1:1";
/// The session read of the signed-in member.
const SESSION: &str = "/v1/session";

fn refreshed() -> Value {
    json!({
        "access_token": "ghu_refreshed",
        "expires_in": 28800,
        "refresh_token": "ghr_refreshed",
        "refresh_token_expires_in": 15897600,
        "scope": "",
        "token_type": "bearer"
    })
}

fn login_unavailable() -> Value {
    json!({"type": "error", "error": {
        "type": "permission_error",
        "code": "login_unavailable",
        "message": "The login is unavailable."
    }})
}

#[tokio::test]
async fn a_running_turn_gets_its_starters_token_and_a_turn_without_a_grant_gets_none() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let github = TokenEndpoint::start(refreshed());
    let gateway = github_replica(&fixture, &github.origin);
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let fresh = tokens("ghu_fresh", "ghr_fresh", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &fresh, Utc::now());
    let (_, credential) = start_turn(&fixture, gateway.issuer.as_ref(), login);
    let url = credential.git_credential_url.clone().unwrap();

    let response = gateway
        .router()
        .oneshot(git_request(&url, &credential))
        .await;

    let answered = answer(response.unwrap()).await;
    assert_eq!(
        answered,
        (
            StatusCode::OK,
            Some("no-store".into()),
            json!({"token": "ghu_fresh"})
        )
    );
    let (_, other) = start_turn_by(
        &fixture,
        gateway.issuer.as_ref(),
        Reader::Admin,
        TurnLogin::Personal(login),
    );
    assert_eq!(other.git_credential_url, None);
    let response = gateway.router().oneshot(git_request(&url, &other)).await;
    assert_eq!(response.unwrap().status(), StatusCode::NO_CONTENT);
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}

#[tokio::test]
async fn an_expiring_grant_refreshes_at_the_app_token_url_and_keeps_the_new_tokens() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let github = TokenEndpoint::start(refreshed());
    let gateway = github_replica(&fixture, &github.origin);
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let expiring = tokens(
        "ghu_expiring",
        "ghr_expiring",
        Utc::now() + TimeDelta::seconds(30),
    );
    let grant = keep_grant(&fixture, Reader::Owner, &expiring, Utc::now());
    let (_, credential) = start_turn(&fixture, gateway.issuer.as_ref(), login);
    let url = credential.git_credential_url.clone().unwrap();

    let response = gateway
        .router()
        .oneshot(git_request(&url, &credential))
        .await;

    let (status, _, body) = answer(response.unwrap()).await;
    assert_eq!(
        (status, body),
        (StatusCode::OK, json!({"token": "ghu_refreshed"}))
    );
    assert_eq!(
        github.finish(),
        [Refresh {
            path: "/login/oauth/access_token".into(),
            body: json!({
                "grant_type": "refresh_token",
                "client_id": CLIENT_ID,
                "client_secret": CLIENT_SECRET,
                "refresh_token": "ghr_expiring"
            }),
        }]
    );
    let stored = stored_tokens(&fixture, grant).unwrap();
    assert_eq!(
        (stored.access_token.expose(), stored.refresh_token.expose()),
        ("ghu_refreshed", "ghr_refreshed")
    );
}

#[tokio::test]
async fn an_ended_or_unknown_turn_gets_no_github_token() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let github = TokenEndpoint::start(refreshed());
    let gateway = github_replica(&fixture, &github.origin);
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let fresh = tokens("ghu_fresh", "ghr_fresh", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &fresh, Utc::now());
    let (ended, credential) = start_turn(&fixture, gateway.issuer.as_ref(), login);
    let url = credential.git_credential_url.clone().unwrap();
    let mut end = |queries: &mut dyn Queries| queries.end_agent_turn(ended, Utc::now());
    fixture.store.transaction(&mut Callback(&mut end)).unwrap();

    let response = gateway
        .router()
        .oneshot(git_request(&url, &credential))
        .await;

    assert_invalid_turn(response.unwrap()).await;
    let (unknown, credential) = start_turn(&fixture, gateway.issuer.as_ref(), login);
    diesel::delete(agent_turns::table.find(unknown))
        .execute(&mut fixture.connection())
        .unwrap();
    let response = gateway
        .router()
        .oneshot(git_request(&url, &credential))
        .await;
    assert_invalid_turn(response.unwrap()).await;
    assert_eq!(github.finish(), [], "refreshes for refused turns");
}

#[tokio::test]
async fn a_revoked_grant_is_refused_and_marked_and_reads_as_not_usable() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let github = TokenEndpoint::start(json!({
        "error": "bad_refresh_token",
        "error_description": "The refresh token passed is incorrect or expired.",
        "error_uri": "https://docs.github.com/apps/managing-oauth-apps/troubleshooting-oauth-app-access-token-request-errors/#bad-refresh-token"
    }));
    let gateway = github_replica(&fixture, &github.origin);
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let expiring = tokens(
        "ghu_expiring",
        "ghr_revoked",
        Utc::now() + TimeDelta::seconds(30),
    );
    let grant = keep_grant(&fixture, Reader::Owner, &expiring, Utc::now());
    let (_, credential) = start_turn(&fixture, gateway.issuer.as_ref(), login);
    let url = credential.git_credential_url.clone().unwrap();

    let response = gateway
        .router()
        .oneshot(git_request(&url, &credential))
        .await;

    let (status, _, body) = answer(response.unwrap()).await;
    assert_eq!((status, body), (StatusCode::FORBIDDEN, login_unavailable()));
    gateway.gateway.finish().await;
    assert_eq!(github.finish().len(), 1, "refreshes of the revoked grant");
    let marked = github_user_tokens::table
        .find(grant)
        .select(github_user_tokens::refused_at.is_not_null())
        .first::<bool>(&mut fixture.connection())
        .unwrap();
    assert!(marked, "the grant carries a refusal mark");
    let session = fixture
        .response(get(Some(Reader::Owner), SESSION), 200)
        .await;
    assert_eq!(session["user"]["githubTokenUsable"], false);
}

#[tokio::test]
async fn a_removed_grant_gets_no_github_token() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let github = TokenEndpoint::start(refreshed());
    let gateway = github_replica(&fixture, &github.origin);
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let fresh = tokens("ghu_fresh", "ghr_fresh", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &fresh, Utc::now());
    let (_, credential) = start_turn(&fixture, gateway.issuer.as_ref(), login);
    let url = credential.git_credential_url.clone().unwrap();
    let mut disconnect =
        |queries: &mut dyn Queries| queries.delete_github_identity(Reader::Owner.id());
    fixture
        .store
        .transaction(&mut Callback(&mut disconnect))
        .unwrap();

    let response = gateway
        .router()
        .oneshot(git_request(&url, &credential))
        .await;

    let (status, _, body) = answer(response.unwrap()).await;
    assert_eq!((status, body), (StatusCode::FORBIDDEN, login_unavailable()));
    assert_eq!(github.finish(), [], "refreshes of a removed grant");
}
