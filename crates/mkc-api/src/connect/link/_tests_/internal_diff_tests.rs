//! The internal diff route validates its request and answers from its own registry.

#![allow(clippy::unwrap_used)]

use axum::http::{Method, Request, StatusCode};
use bytes::Bytes;
use http_body_util::{BodyExt, Either, Full};
use mokly_link::channel::LinkBody;
use serde_json::{Value, json};
use unimock::Unimock;

use super::super::test_support::{LINK, state};

const VALID: &str = r#"{"rootId":"repo","path":"src/main.rs"}"#;

async fn request(method: Method, path: &str, body: &str) -> (StatusCode, Bytes) {
    let state = state(Unimock::new(()));
    let response = state
        .internal_request(
            Request::builder()
                .method(method)
                .uri(path)
                .body(
                    Either::<_, LinkBody>::Left(Full::new(Bytes::copy_from_slice(body.as_bytes())))
                        .boxed_unsync(),
                )
                .unwrap(),
        )
        .await;
    let status = response.status();
    let body = response.into_body().collect().await.unwrap().to_bytes();
    (status, body)
}

#[tokio::test]
async fn internal_diff_rejects_methods_other_than_post() {
    let path = format!("/links/{LINK}/diff");
    let result = request(Method::GET, &path, VALID).await;
    assert_eq!(result, (StatusCode::BAD_REQUEST, Bytes::new()));
}

#[tokio::test]
async fn internal_diff_rejects_a_bad_body_with_an_empty_400() {
    let path = format!("/links/{LINK}/diff");
    let invalid = r#"{"rootId":"repo","path":"src/main.rs","unexpected":true}"#;
    let result = request(Method::POST, &path, invalid).await;
    assert_eq!(result, (StatusCode::BAD_REQUEST, Bytes::new()));
}

#[tokio::test]
async fn internal_diff_for_an_unheld_link_answers_not_held() {
    let path = format!("/links/{LINK}/diff");
    let (status, body) = request(Method::POST, &path, VALID).await;
    assert_eq!(status, StatusCode::OK);
    let body: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(body, json!({"answer":"not-held"}));
}
