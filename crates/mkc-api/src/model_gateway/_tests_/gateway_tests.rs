//! Refusals of a turn that no longer runs, the refusal mark, and key rotation.

#![allow(clippy::unwrap_used)]

use axum::body::Body;
use axum::http::{Method, Request, StatusCode, header};
use chrono::Utc;
use diesel::prelude::*;
use mkc_db::schema::agent_logins::agent_logins;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::{Value, json};
use tower::ServiceExt;
use url::Url;

use crate::agent_logins::tests::ACCOUNT;
use crate::agent_sessions::tests::support::{Reader, get};

use super::support::{
    assert_invalid_turn, connect, gateway_fixture, model_request, replica, served, start_turn,
};
use super::upstream::Upstream;

fn endpoint(origin: &str) -> Value {
    json!({"kind": "endpoint", "url": format!("{origin}/anthropic"), "apiKey": "endpoint-key"})
}

#[tokio::test]
async fn an_ended_turn_is_refused_before_the_upstream_call() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(200);
    let login = connect(&fixture, &endpoint(&upstream.origin)).await;
    let (turn, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let request = model_request(&credential);
    let response = fixture.router.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    let mut end = |queries: &mut dyn Queries| queries.end_agent_turn(turn, Utc::now());
    fixture.store.transaction(&mut Callback(&mut end)).unwrap();

    let request = model_request(&credential);
    assert_invalid_turn(fixture.router.clone().oneshot(request).await.unwrap()).await;
    assert_eq!(upstream.finish().len(), 1, "requests at the provider");
}

#[tokio::test]
async fn a_replaced_login_ends_its_turn_at_the_next_request() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(200);
    let login = connect(&fixture, &endpoint(&upstream.origin)).await;
    let (_, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let request = model_request(&credential);
    let response = fixture.router.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    connect(&fixture, &endpoint(&upstream.origin)).await;

    let request = model_request(&credential);
    assert_invalid_turn(fixture.router.clone().oneshot(request).await.unwrap()).await;
    assert_eq!(upstream.finish().len(), 1, "requests at the provider");
}

#[tokio::test]
async fn a_revocation_holds_on_another_replica_of_the_same_database() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(200);
    let login = connect(&fixture, &endpoint(&upstream.origin)).await;
    let (_, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let other = replica(&fixture, [0, 1, 2]);
    let response = other
        .router()
        .oneshot(model_request(&credential))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    let base = Url::parse(&credential.gateway_url).unwrap();
    let revoke = Request::builder()
        .method(Method::POST)
        .uri(base.path().replace("/v1/model/claude", "/v1/turn/revoke"))
        .header(
            header::AUTHORIZATION,
            format!("Bearer {}", credential.token.expose()),
        )
        .body(Body::empty())
        .unwrap();
    let response = fixture.router.clone().oneshot(revoke).await.unwrap();
    assert_eq!(response.status(), StatusCode::NO_CONTENT);

    let request = model_request(&credential);
    assert_invalid_turn(other.router().oneshot(request).await.unwrap()).await;
    assert_eq!(upstream.finish().len(), 1, "requests at the provider");
}

#[tokio::test]
async fn an_upstream_401_marks_the_login_once_the_gateway_finishes() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(401);
    let login = connect(&fixture, &endpoint(&upstream.origin)).await;
    let (_, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let request = model_request(&credential);
    let response = fixture.router.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    upstream.finish();

    served(&fixture).gateway.finish().await;

    let refusal = agent_logins::table
        .find(login.id)
        .select(agent_logins::refusal)
        .first::<Option<String>>(&mut fixture.connection())
        .unwrap();
    assert_eq!(refusal.as_deref(), Some("unauthorized"));
    let list = fixture
        .response(get(Some(Reader::Owner), ACCOUNT), 200)
        .await;
    assert_eq!(list["items"][0]["state"], "refused");
}

#[tokio::test]
async fn a_token_of_the_second_key_passes_and_one_of_the_third_does_not() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(200);
    let login = connect(&fixture, &endpoint(&upstream.origin)).await;
    let second = replica(&fixture, [1, 0, 2]);
    let (_, credential) = start_turn(&fixture, second.issuer.as_ref(), login);
    let request = model_request(&credential);
    let response = fixture.router.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    let third = replica(&fixture, [2, 0, 1]);
    let (_, credential) = start_turn(&fixture, third.issuer.as_ref(), login);
    let request = model_request(&credential);
    assert_invalid_turn(fixture.router.clone().oneshot(request).await.unwrap()).await;
    assert_eq!(upstream.finish().len(), 1, "requests at the provider");
}
