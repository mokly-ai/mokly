//! A turn token that the issuer signed reaches the provider with the login.

#![allow(clippy::unwrap_used)]

use axum::body::{Body, to_bytes};
use axum::http::{Request, StatusCode, header};
use serde_json::{Value, json};
use tower::ServiceExt;

use crate::agent_logins::tests::fixture;

use super::support::{
    MODEL_BODY, connect, endpoint, gateway_fixture, local_provider, model_request, served,
    start_turn,
};
use super::upstream::{Recorded, Upstream};

#[tokio::test]
async fn gateway_answers_stay_outside_the_rest_layers() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let request = Request::builder()
        .uri("/gateway/unknown")
        .body(Body::empty())
        .unwrap();
    let response = fixture.router.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::NOT_FOUND);
    assert!(response.headers().get(header::CACHE_CONTROL).is_none());
    assert!(response.headers().get("x-request-id").is_none());
    let body = to_bytes(response.into_body(), 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(body["error"]["code"], "model_route_not_found");
}

#[tokio::test]
async fn an_endpoint_login_reaches_its_address_through_the_api_router() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(200);
    let login = connect(&fixture, &endpoint(&upstream.origin)).await;
    let (_, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    assert_eq!(
        credential.gateway_url,
        "https://api.mokly.example/gateway/v1/model/claude"
    );

    let response = fixture
        .router
        .clone()
        .oneshot(model_request(&credential))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let answer = to_bytes(response.into_body(), 1024).await.unwrap();
    assert_eq!(answer.as_ref(), br#"{"id":"answer"}"#);
    assert_eq!(
        upstream.finish(),
        [Recorded {
            path: "/anthropic/v1/messages".into(),
            body: MODEL_BODY.into(),
            authorization: None,
            api_key: Some("endpoint-key".into()),
            beta: Some("claude-code-20250219".into()),
            user_agent: Some("claude-cli/1".into()),
        }]
    );
}

#[tokio::test]
async fn a_key_and_a_subscription_reach_the_provider_with_their_own_headers() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let cases = [
        (
            json!({"kind": "api-key", "apiKey": "provider-key"}),
            None,
            Some("provider-key"),
        ),
        (
            json!({"kind": "subscription", "token": "setup-token"}),
            Some("Bearer setup-token"),
            None,
        ),
    ];
    for (body, authorization, api_key) in cases {
        let upstream = Upstream::start(200);
        let gateway = local_provider(&fixture, &upstream.origin, None);
        let login = connect(&fixture, &body).await;
        let (_, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);

        let response = gateway
            .router()
            .oneshot(model_request(&credential))
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK, "{body}");
        assert_eq!(
            upstream.finish(),
            [Recorded {
                path: "/v1/messages".into(),
                body: MODEL_BODY.into(),
                authorization: authorization.map(Into::into),
                api_key: api_key.map(Into::into),
                beta: Some("claude-code-20250219".into()),
                user_agent: Some("claude-cli/1".into()),
            }],
            "{body}"
        );
    }
}
