//! Validate upgrade grammar and token lookup without a network or database.

#![allow(clippy::unwrap_used)]

use std::io;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use axum::body::Body;
use axum::http::header::{self, HeaderValue};
use axum::http::{Method, Request, Version};
use mkc_store_interface::connect_socket::TokenLink;
use mkc_store_interface::error::Error;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, PROJECT, REPLICA, SANDBOX, replica_clients};
use super::{ConnectLinkListener, LinkListener, LinkListenerOptions, UpgradeError, accept_key};

const KEY: &str = "dGhlIHNhbXBsZSBub25jZQ==";

fn request(token: &str) -> Request<Body> {
    Request::get("/v1/connect/link")
        .version(Version::HTTP_11)
        .header(header::UPGRADE, "websocket")
        .header(header::CONNECTION, "Upgrade")
        .header(header::SEC_WEBSOCKET_VERSION, "13")
        .header(header::SEC_WEBSOCKET_KEY, KEY)
        .header(header::AUTHORIZATION, token)
        .body(Body::empty())
        .unwrap()
}

fn listener(records: Unimock) -> ConnectLinkListener {
    ConnectLinkListener::new(
        Arc::new(records),
        Arc::new(Unimock::new(())),
        REPLICA,
        Arc::new(Unimock::new(())),
        replica_clients(),
        LinkListenerOptions {
            timings: Default::default(),
            links_per_process: 2,
        },
        None,
    )
}

fn row(ended: bool) -> TokenLink {
    TokenLink {
        link_id: LINK,
        sandbox_id: SANDBOX,
        project_id: PROJECT,
        branch: "main".into(),
        replaced: false,
        ended,
    }
}

#[tokio::test]
async fn head_upgrade_is_refused_without_a_token_lookup() {
    let lookups = Arc::new(AtomicUsize::new(0));
    let count = lookups.clone();
    let records = Unimock::new(
        LinkRecordsMock::find_token
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                count.fetch_add(1, Ordering::SeqCst);
                Ok(None)
            })),
    )
    .no_verify_in_drop();
    let listener = listener(records);
    let mut request = request("Bearer foo");
    *request.method_mut() = Method::HEAD;

    let result = listener.upgrade(request).await;
    assert_eq!(
        (
            matches!(result, Err(UpgradeError::InvalidRequest)),
            lookups.load(Ordering::SeqCst),
        ),
        (true, 0),
        "HEAD must fail validation before token lookup: {result:?}"
    );
}

#[tokio::test(start_paused = true)]
async fn invalid_upgrade_fields_are_refused_before_token_lookup() {
    let records = Unimock::new(
        LinkRecordsMock::find_token
            .each_call(matching!(_))
            .answers(&|_, _| Ok(None)),
    )
    .no_verify_in_drop();
    let listener = listener(records);
    let mut wrong_version = request("Bearer foo");
    *wrong_version.version_mut() = Version::HTTP_10;
    let mut cases = vec![("HTTP/1.0", wrong_version)];

    for (label, name, replacement) in [
        ("missing upgrade", header::UPGRADE, None),
        (
            "wrong upgrade token",
            header::UPGRADE,
            Some("not-websocket"),
        ),
        ("missing connection", header::CONNECTION, None),
        (
            "wrong connection token",
            header::CONNECTION,
            Some("upgraded"),
        ),
        (
            "missing WebSocket version",
            header::SEC_WEBSOCKET_VERSION,
            None,
        ),
        (
            "wrong WebSocket version",
            header::SEC_WEBSOCKET_VERSION,
            Some("12"),
        ),
        ("missing key", header::SEC_WEBSOCKET_KEY, None),
        ("malformed key", header::SEC_WEBSOCKET_KEY, Some("??")),
        ("wrong key length", header::SEC_WEBSOCKET_KEY, Some("Zm9v")),
        ("missing bearer", header::AUTHORIZATION, None),
        ("wrong scheme", header::AUTHORIZATION, Some("Basic foo")),
        ("missing separator", header::AUTHORIZATION, Some("Bearer")),
        ("padding alone", header::AUTHORIZATION, Some("Bearer ==")),
        (
            "interior padding",
            header::AUTHORIZATION,
            Some("Bearer abc=d"),
        ),
        (
            "invalid token character",
            header::AUTHORIZATION,
            Some("Bearer foo%bar"),
        ),
    ] {
        let mut req = request("Bearer foo");
        req.headers_mut().remove(&name);
        if let Some(value) = replacement {
            req.headers_mut()
                .insert(name, HeaderValue::from_static(value));
        }
        cases.push((label, req));
    }
    for (label, name, value) in [
        (
            "duplicate WebSocket version",
            header::SEC_WEBSOCKET_VERSION,
            "13",
        ),
        ("duplicate key", header::SEC_WEBSOCKET_KEY, KEY),
        ("duplicate bearer", header::AUTHORIZATION, "Bearer foo"),
    ] {
        let mut req = request("Bearer foo");
        req.headers_mut()
            .append(name, HeaderValue::from_static(value));
        cases.push((label, req));
    }
    let mut refused_incorrectly = Vec::new();
    for (label, req) in cases {
        if !matches!(
            listener.upgrade(req).await,
            Err(UpgradeError::InvalidRequest)
        ) {
            refused_incorrectly.push(label);
        }
    }
    assert_eq!(refused_incorrectly, Vec::<&str>::new());
}

#[tokio::test(start_paused = true)]
async fn valid_bearer_grammar_reaches_lookup_and_refuses_unknown_ended_or_replaced_links() {
    let long = "z".repeat(600);
    let records = Unimock::new((
        LinkRecordsMock::find_token
            .next_call(matching!(
                "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae"
            ))
            .returns(Ok(None)),
        LinkRecordsMock::find_token
            .next_call(matching!(
                "17a25c0c00eaecb2f6d3eba41aadb7de18e0ce83bb80f1b7be2a3ba71205369a"
            ))
            .returns(Ok(Some(row(true)))),
        LinkRecordsMock::find_token
            .next_call(matching!(
                "316bad61cf060f40ae123d5bb507f5dd24da222a3df2184cc36d772817285af2"
            ))
            .returns(Ok(None)),
        LinkRecordsMock::find_token
            .next_call(matching!(
                "6c1aa50442a93e42c0eb2907cf4e017cd19547891fa190f3ea473582b0479290"
            ))
            .returns(Ok(Some(TokenLink {
                replaced: true,
                ..row(false)
            }))),
    ));
    let listener = listener(records);
    for (case, authorization) in [
        ("unknown link", "Bearer foo"),
        ("ended link", "bEaReR   a._~+/-=="),
        ("long unknown token", &format!("Bearer {long}")),
        ("replaced link", "Bearer replaced"),
    ] {
        let mut req = request(authorization);
        req.headers_mut()
            .insert(header::CONNECTION, HeaderValue::from_static("keep-alive"));
        req.headers_mut().append(
            header::CONNECTION,
            HeaderValue::from_static("other, UpGrAdE"),
        );
        req.headers_mut().insert(
            header::UPGRADE,
            HeaderValue::from_static("other, WebSocket"),
        );
        req.headers_mut().insert(
            header::ORIGIN,
            HeaderValue::from_static("https://unknown.test"),
        );
        let result = listener.upgrade(req).await;
        assert!(
            matches!(result, Err(UpgradeError::TokenRefused)),
            "{case}: {result:?}"
        );
    }
}

#[tokio::test(start_paused = true)]
async fn storage_and_missing_upgrade_errors_are_internal() {
    let records = Unimock::new((
        LinkRecordsMock::find_token
            .next_call(matching!(_))
            .answers(&|_, _| Err(Error::internal(io::Error::other("query failed")))),
        LinkRecordsMock::find_token
            .next_call(matching!(_))
            .returns(Ok(Some(row(false)))),
    ));
    let listener = listener(records);
    for case in ["store error", "no OnUpgrade"] {
        assert!(
            matches!(
                listener.upgrade(request("Bearer foo")).await,
                Err(UpgradeError::Internal(_))
            ),
            "{case}"
        );
    }
}

#[test]
fn accept_key_matches_rfc_6455_example() {
    assert_eq!(
        accept_key(KEY).unwrap(),
        HeaderValue::from_static("s3pPLMBiTxaQ9kYGzzhZRbK+xOo=")
    );
}
