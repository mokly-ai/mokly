//! A failed store call refuses the request, and its log holds no row value.

#![allow(clippy::unwrap_used)]

use axum::body::to_bytes;
use axum::http::StatusCode;
use diesel::connection::SimpleConnection;
use mokly_test_support::capture::Trace;
use serde_json::Value;
use tokio::runtime::Builder;
use tower::ServiceExt;

use super::capture::{error_events, fields, logged};
use super::support::{
    assert_invalid_turn, connect, endpoint, gateway_fixture, model_request, revoke_request, served,
    start_turn,
};
use super::upstream::Upstream;

/// The text that the failing trigger puts in the `DETAIL` of its error.
const PLANTED: &str = "sk-ant-planted-detail";

#[tokio::test]
async fn unreadable_turn_rows_refuse_the_request_and_the_revocation() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(200);
    let login = connect(&fixture, &endpoint(&upstream.origin)).await;
    let (_, credential) = start_turn(&fixture, served(&fixture).issuer.as_ref(), login);
    let request = model_request(&credential);
    let response = fixture.router.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);

    fixture
        .connection()
        .batch_execute("ALTER TABLE agent_turns RENAME TO hidden_agent_turns")
        .unwrap();

    let request = model_request(&credential);
    assert_invalid_turn(fixture.router.clone().oneshot(request).await.unwrap()).await;
    let revoke = revoke_request(&credential);
    let response = fixture.router.clone().oneshot(revoke).await.unwrap();
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    let body = to_bytes(response.into_body(), 1024).await.unwrap();
    let body: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(body["error"]["code"], "revocation_unavailable");
    assert_eq!(upstream.finish().len(), 1, "requests at the provider");
}

#[test]
fn a_failed_revocation_logs_its_cause_without_the_database_detail() {
    let runtime = Builder::new_current_thread().enable_all().build().unwrap();
    let Some(fixture) = runtime.block_on(async { gateway_fixture() }) else {
        return;
    };
    let credential = runtime.block_on(async {
        let login = connect(&fixture, &endpoint("http://127.0.0.1:1")).await;
        start_turn(&fixture, served(&fixture).issuer.as_ref(), login).1
    });
    fixture
        .connection()
        .batch_execute(&format!(
            "CREATE FUNCTION reject_turn_revoke() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN RAISE EXCEPTION 'test turn revoke failure' USING DETAIL = '{PLANTED}'; END; $$;
            CREATE TRIGGER reject_turn_revoke BEFORE UPDATE ON agent_turns FOR EACH ROW
            EXECUTE FUNCTION reject_turn_revoke();"
        ))
        .unwrap();
    let trace = Trace::default();

    let revoke = fixture.router.clone().oneshot(revoke_request(&credential));
    let response = trace.in_scope(|| runtime.block_on(revoke)).unwrap();

    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(
        error_events(&trace),
        [fields(&[
            ("message", "store operation failed"),
            ("operation", r#""revoke agent turn""#),
            ("error", "revoke agent turn: test turn revoke failure"),
        ])]
    );
    assert!(!logged(&trace, PLANTED), "the database detail was logged");
}
