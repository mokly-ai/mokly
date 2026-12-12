//! The Git credential route refuses a turn that it gives no token, over
//! Postgres and the API's router.

#![allow(clippy::unwrap_used)]

use axum::http::{HeaderName, StatusCode, header};
use chrono::{TimeDelta, Utc};
use mkc_github_interface::user_tokens::{Error, Result, ScopedToken};
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::store::{Callback, Queries};
use runner_protocol::credentials::TurnCredential;
use tower::ServiceExt;

use crate::agent_sessions::tests::seed::disconnect_installation;
use crate::agent_sessions::tests::support::Reader;

use super::credential_support::{
    FakeGitHub, api_now, ask, ask_at, ask_with, credential_fixture, granted, login_unavailable,
    rows, scoped, turn_token_invalid,
};
use super::grants::{keep_grant, tokens};
use super::support::{connect, endpoint, revoke_request, served, start_turn, start_turn_at};
use super::token_endpoint::{TokenEndpoint, refreshed};

/// A model login whose upstream no test request reaches.
const UNUSED_UPSTREAM: &str = "http://127.0.0.1:1";

/// GitHub refuses the user token, then the request.
fn refusing(call: usize) -> Result<ScopedToken> {
    match call {
        1 => Err(Error::UserTokenRefused),
        _ => Err(Error::RequestRefused { status: 422 }),
    }
}

/// The bearer header of `credential`, which a `Connection` header names.
fn hop_by_hop(credential: &TurnCredential) -> Vec<(HeaderName, String)> {
    vec![
        (
            header::AUTHORIZATION,
            format!("Bearer {}", credential.token.expose()),
        ),
        (header::CONNECTION, "keep-alive, Authorization".into()),
    ]
}

#[tokio::test]
async fn stopped_expired_and_unknown_turns_get_401_with_no_scoped_call() {
    let fake = FakeGitHub::new(scoped);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &user, Utc::now());
    let issuer = served(&fixture).issuer.as_ref();
    let (_, revoked) = start_turn(&fixture, issuer, login);
    let (ended, ended_credential) = start_turn(&fixture, issuer, login);
    let (_, running) = start_turn(&fixture, issuer, login);
    let three_hours_ago = api_now() - TimeDelta::hours(3);
    let personal = TurnLogin::Personal(login);
    let (_, expired) = start_turn_at(&fixture, issuer, Reader::Owner, personal, three_hours_ago);
    let revocation = fixture.router.clone().oneshot(revoke_request(&revoked));
    assert_eq!(revocation.await.unwrap().status(), StatusCode::NO_CONTENT);
    let mut end = |queries: &mut dyn Queries| queries.end_agent_turn(ended, Utc::now()).map(|_| ());
    fixture.store.transaction(&mut Callback(&mut end)).unwrap();
    let url = revoked.git_credential_url.clone().unwrap();

    let answers = [
        ("a runner revocation", ask(&fixture, &revoked).await),
        ("an end", ask(&fixture, &ended_credential).await),
        ("a passed expiry", ask(&fixture, &expired).await),
        (
            "an unknown token",
            ask_at(&fixture, &url, Some("Bearer not-a-turn-token".into())).await,
        ),
        ("no header", ask_at(&fixture, &url, None).await),
        (
            "a running turn's token in another scheme",
            ask_at(
                &fixture,
                &url,
                Some(format!("Basic {}", running.token.expose())),
            )
            .await,
        ),
        (
            "a running turn's token in a hop-by-hop header",
            ask_with(&fixture, &url, hop_by_hop(&running)).await,
        ),
    ];

    for (case, answered) in answers {
        assert_eq!(answered, turn_token_invalid(), "{case}");
    }
    assert_eq!(fake.scoped_calls(), [], "scoped calls");
    assert_eq!(github.finish(), [], "refreshes for refused turns");
}

#[tokio::test]
async fn a_project_that_fails_the_access_rule_gets_403_and_its_kept_token_is_retired() {
    let fake = FakeGitHub::new(scoped);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &user, Utc::now());
    let (turn, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let first = ask(&fixture, &credential).await;
    let mut disconnect = disconnect_installation;
    fixture
        .store
        .transaction(&mut Callback(&mut disconnect))
        .unwrap();

    let refused = ask(&fixture, &credential).await;

    assert_eq!(first, granted("ghs_scoped_1"));
    assert_eq!(refused, login_unavailable());
    assert_eq!(fake.scoped_calls().len(), 1, "scoped calls");
    assert_eq!(rows(&fixture, turn), [true]);
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}

#[tokio::test]
async fn githubs_refusals_of_the_scoped_call_get_403_and_keep_no_row() {
    let fake = FakeGitHub::new(refusing);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &user, Utc::now());
    let (turn, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);

    let refused_user_token = ask(&fixture, &credential).await;
    let refused_request = ask(&fixture, &credential).await;

    assert_eq!(refused_user_token, login_unavailable(), "GitHub's 404");
    assert_eq!(refused_request, login_unavailable(), "GitHub's 422");
    assert_eq!(fake.scoped_calls().len(), 2, "scoped calls");
    assert_eq!(rows(&fixture, turn), Vec::<bool>::new(), "rows");
}
