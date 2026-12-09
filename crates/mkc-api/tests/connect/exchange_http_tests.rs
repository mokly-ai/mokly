//! Exchange replies from the real API, backed by Postgres.

use mkc_api::connect::error::Error;
use reqwest::{StatusCode, header};
use serde_json::{Value, json};

use super::application_fixture::{HttpApi, assert_failure, exchange_time};
use super::fixture::{Harness, LINK_PATH, SANDBOX, body};

#[tokio::test]
async fn exchange_returns_a_link_grant_without_a_session() {
    let db = Harness::new().unwrap();
    let issued = db.start(SANDBOX, 1);
    let api = HttpApi::start(&db, 2).await;
    let response = api.exchange(&body(&issued.code)).await;
    let status = response.status();
    let cache = response.headers().get(header::CACHE_CONTROL).cloned();
    let payload: Value = response.json().await.unwrap();
    assert_eq!(status, StatusCode::OK, "{payload}");
    assert_eq!(cache.unwrap(), "no-store");
    assert_eq!(
        payload,
        json!({
            "linkToken": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAE",
            "linkUrl": format!("ws://{}{}", api.origin.trim_start_matches("http://"), LINK_PATH),
            "hostOrigin": "http://localhost:8081",
            "viewerUrl": "http://localhost:8081/acme/widgets/branches?branch=topic%2Fwork",
        })
    );
    api.stop().await;
}

#[tokio::test]
async fn exchange_refuses_invalid_json_fields() {
    let db = Harness::new().unwrap();
    let api = HttpApi::start(&db, 2).await;
    assert_failure(
        api.exchange(&json!({})).await,
        StatusCode::BAD_REQUEST,
        "validation-failed",
    )
    .await;
    api.stop().await;
}

#[tokio::test]
async fn exchange_requests_an_update_for_an_unsupported_version() {
    let db = Harness::new().unwrap();
    let issued = db.start(SANDBOX, 1);
    let api = HttpApi::start(&db, 2).await;
    let mut request = body(&issued.code);
    request["linkVersion"] = 2.into();
    assert_failure(
        api.exchange(&request).await,
        StatusCode::UPGRADE_REQUIRED,
        "connect-unsupported-version",
    )
    .await;
    let fields = request.as_object_mut().unwrap();
    fields.remove("platform");
    fields.insert("machineKind".into(), "sandbox".into());
    assert_failure(
        api.exchange(&request).await,
        StatusCode::UPGRADE_REQUIRED,
        "connect-unsupported-version",
    )
    .await;
    api.stop().await;
}

#[tokio::test]
async fn exchange_refuses_an_unknown_code() {
    let db = Harness::new().unwrap();
    let api = HttpApi::start(&db, 2).await;
    assert_failure(
        api.exchange(&body("unknown")).await,
        StatusCode::BAD_REQUEST,
        "connect-code-invalid",
    )
    .await;
    api.stop().await;
}

#[tokio::test]
async fn exchange_refuses_a_checkout_that_does_not_match_the_code() {
    let db = Harness::new().unwrap();
    let issued = db.start(SANDBOX, 1);
    let api = HttpApi::start(&db, 2).await;
    let mut request = body(&issued.code);
    request["configPath"] = "other/mokly.config.json".into();
    assert_failure(
        api.exchange(&request).await,
        StatusCode::FORBIDDEN,
        "permission-denied",
    )
    .await;
    api.stop().await;
}

#[tokio::test]
async fn exchange_refuses_a_full_peer_window_with_retry_after() {
    let db = Harness::new().unwrap();
    let api = HttpApi::start(&db, 2).await;
    let issued = db.start(SANDBOX, 1);
    for sequence in 10..30 {
        let result = db.exchange_at(sequence, exchange_time(), &body("unknown"), "127.0.0.1");
        assert!(
            matches!(result, Err(Error::CodeRefused)),
            "{:?}",
            result.err()
        );
    }
    let response = api.exchange(&body(&issued.code)).await;
    let retry = response.headers().get(header::RETRY_AFTER).cloned();
    assert_failure(response, StatusCode::TOO_MANY_REQUESTS, "rate-limited").await;
    let seconds: u64 = retry.unwrap().to_str().unwrap().parse().unwrap();
    assert!(seconds > 0, "Retry-After must be positive");
    api.stop().await;
}
