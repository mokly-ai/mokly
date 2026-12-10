//! No sandbox receives a user token, and the end of a turn or the deletion of
//! its project revokes the turn's scoped token through the revoker that the
//! API composed, over Postgres and the API's router.

#![allow(clippy::unwrap_used)]

use axum::body::Body;
use axum::http::{Method, StatusCode, header};
use chrono::{TimeDelta, Utc};
use mkc_store_interface::store::{Callback, Queries};
use serde_json::{Value, json};
use tower::ServiceExt;

use crate::agent_sessions::tests::support::{Fixture, PROJECT, Reader, request};

use super::credential_support::{
    FakeGitHub, SCOPE, ask, claims, credential_fixture, gateway_alone, granted, login_unavailable,
    rows, scoped,
};
use super::grants::{answer, git_request, github_replica, keep_grant, tokens};
use super::support::{connect, endpoint, served, start_turn};
use super::token_endpoint::{TokenEndpoint, refreshed};

/// A model login whose upstream no test request reaches.
const UNUSED_UPSTREAM: &str = "http://127.0.0.1:1";

#[tokio::test]
async fn no_sandbox_receives_a_user_token() {
    let fake = FakeGitHub::new(scoped);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &user, Utc::now());
    let (_, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let url = credential.git_credential_url.clone().unwrap();

    let issued = serde_json::to_string(&credential).unwrap();
    let own_route = gateway_alone(&fixture).oneshot(git_request(&url, &credential));
    let own_answer = answer(own_route.await.unwrap()).await;
    let routed = ask(&fixture, &credential).await;
    let without_github = github_replica(&fixture, &github.origin, None).router();
    let unrouted = answer(
        without_github
            .oneshot(git_request(&url, &credential))
            .await
            .unwrap(),
    )
    .await;

    assert!(!issued.contains("ghu_member"), "the issued credential");
    assert_eq!(
        claims(&credential).github_login_id,
        None,
        "the token's claims"
    );
    assert_eq!(
        own_answer,
        (StatusCode::NO_CONTENT, None, Value::Null),
        "the embedded gateway's own Git route"
    );
    assert_eq!(routed, granted("ghs_scoped_1"));
    assert_eq!(fake.scoped_calls(), [("ghu_member".to_owned(), SCOPE)]);
    assert_eq!(
        unrouted,
        login_unavailable(),
        "an API without GitHub's scoped call"
    );
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}

#[tokio::test]
async fn the_end_of_a_turn_revokes_its_scoped_token() {
    let fake = FakeGitHub::new(scoped);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &user, Utc::now());
    let (turn, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let made = ask(&fixture, &credential).await;
    let mut end = |queries: &mut dyn Queries| queries.end_agent_turn(turn, Utc::now()).map(|_| ());
    fixture.store.transaction(&mut Callback(&mut end)).unwrap();

    run_composed_revokers(&fixture);

    assert_eq!(made, granted("ghs_scoped_1"));
    assert_eq!(fake.revoked(), ["ghs_scoped_1"]);
    assert_eq!(rows(&fixture, turn), Vec::<bool>::new());
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}

#[tokio::test]
async fn deleting_the_project_of_a_running_turn_still_revokes_its_scoped_token() {
    let fake = FakeGitHub::new(scoped);
    let github = TokenEndpoint::start(refreshed());
    let Some(fixture) = credential_fixture(&fake, &github.origin) else {
        return;
    };
    let login = connect(&fixture, &endpoint(UNUSED_UPSTREAM)).await;
    let user = tokens("ghu_member", "ghr_member", Utc::now() + TimeDelta::hours(8));
    keep_grant(&fixture, Reader::Owner, &user, Utc::now());
    let (turn, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let made = ask(&fixture, &credential).await;
    delete_project(&fixture).await;

    run_composed_revokers(&fixture);

    assert_eq!(made, granted("ghs_scoped_1"));
    assert_eq!(fake.revoked(), ["ghs_scoped_1"]);
    assert_eq!(rows(&fixture, turn), Vec::<bool>::new());
    assert_eq!(github.finish(), [], "refreshes of a fresh grant");
}

/// Run one pass of each revoker that the fixture's API composed, so that an
/// API with no revoker revokes nothing.
fn run_composed_revokers(fixture: &Fixture) {
    for revoker in served(fixture).scoped_token_revoker.iter() {
        revoker.run_once();
    }
}

/// Delete the fixture's project as its owner does, through the project route
/// with the project's own name and version.
async fn delete_project(fixture: &Fixture) {
    let mut project = None;
    fixture
        .store
        .read(&mut Callback(&mut |queries| {
            project = queries.project(PROJECT)?;
            Ok(())
        }))
        .unwrap();
    let project = project.unwrap();
    let body = json!({"confirmationName": project.name, "version": project.version});
    let path = format!("/v1/projects/{}", PROJECT.0);
    let deletion = request(Method::DELETE, Some(Reader::Owner), &path, true)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(body.to_string()))
        .unwrap();
    fixture.response(deletion, 204).await;
}
