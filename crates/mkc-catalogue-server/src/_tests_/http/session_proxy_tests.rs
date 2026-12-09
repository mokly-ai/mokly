//! Request and response filtering at the session host.

use std::sync::Arc;

use axum::body::{Body, Bytes, to_bytes};
use axum::http::{Method, Response, StatusCode, Uri, header};
use http_body_util::{BodyExt, Full};
use mkc_session_host::LinkBody;
use mkc_session_host::error::ScreenError;
use mkc_session_host::replica_client::ReplicaScreenClientMock;
use tokio::sync::mpsc;
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use crate::test_support::locations;

use super::session_fixture::{
    ADDRESS, APP, BRANCH, COOKIE, FOREIGN, LINK, RENDER, authorized, build_router, request,
};

fn body(bytes: &'static [u8]) -> LinkBody {
    Full::new(Bytes::from_static(bytes))
        .map_err(|never| match never {})
        .boxed_unsync()
}

#[tokio::test]
async fn session_proxy_copies_only_allowed_request_and_response_fields() {
    let (observe, seen) = mpsc::unbounded_channel();
    let replica = Unimock::new(
        ReplicaScreenClientMock::send
            .some_call(matching!(&ADDRESS, &LINK, _))
            .answers_arc(Arc::new(move |_, _, _, request| {
                let target = Uri::from(request.path_and_query().clone());
                observe.send(request.into_http(target)).unwrap();
                Box::pin(async {
                    Ok(Response::builder()
                        .status(202)
                        .header(header::CONTENT_TYPE, "text/plain")
                        .header(header::CONTENT_ENCODING, "gzip")
                        .header(header::CONTENT_LENGTH, "5")
                        .header(header::ETAG, r#"W/"screens""#)
                        .header(header::LAST_MODIFIED, "Thu, 10 Dec 2026 00:00:00 GMT")
                        .header(header::RETRY_AFTER, "4")
                        .header(header::LOCATION, "/mokly-viewer/deployment.json")
                        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, FOREIGN)
                        .header(header::ACCESS_CONTROL_ALLOW_CREDENTIALS, "true")
                        .header(header::ACCESS_CONTROL_MAX_AGE, "900")
                        .header(header::SET_COOKIE, "serve=untrusted")
                        .header(header::CACHE_CONTROL, "public")
                        .header("x-serve-secret", "untrusted")
                        .body(body(b"reply"))
                        .unwrap())
                })
            })),
    );
    let mut seen = seen;
    let path = format!("{RENDER}?key=%2B+%25");
    let router = build_router(authorized(), replica);
    let response = router
        .clone()
        .oneshot(
            request(Method::POST, &path)
                .header(header::COOKIE, COOKIE)
                .header(header::AUTHORIZATION, "Bearer reader")
                .header("X-Request-Id", "reader-id")
                .header(header::ACCEPT_ENCODING, "gzip")
                .header(header::CONTENT_LENGTH, "65536")
                .header(header::CONTENT_TYPE, "application/json")
                .header(header::IF_NONE_MATCH, r#"W/"older""#)
                .header(header::ORIGIN, FOREIGN)
                .header("x-mokly-render-token", "render-token")
                .body(Body::from(vec![b'a'; 65_536]))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::ACCEPTED);
    let request = seen.try_recv().unwrap();
    assert_eq!(request.method(), Method::POST);
    assert_eq!(request.uri().path_and_query().unwrap().as_str(), path);
    assert_eq!(request.headers().len(), 6);
    for (name, value) in [
        ("accept-encoding", "gzip"),
        ("content-length", "65536"),
        ("content-type", "application/json"),
        ("if-none-match", r#"W/"older""#),
        ("origin", FOREIGN),
        ("x-mokly-render-token", "render-token"),
    ] {
        assert_eq!(request.headers()[name], value, "{name}");
    }
    assert_eq!(
        request.into_body().collect().await.unwrap().to_bytes(),
        vec![b'a'; 65_536]
    );

    let fields = response.headers();
    for (name, value) in [
        ("content-type", "text/plain"),
        ("content-encoding", "gzip"),
        ("content-length", "5"),
        ("etag", r#"W/"screens""#),
        ("last-modified", "Thu, 10 Dec 2026 00:00:00 GMT"),
        ("retry-after", "4"),
        ("cache-control", "no-store"),
        ("x-content-type-options", "nosniff"),
        ("referrer-policy", "no-referrer"),
        (
            "permissions-policy",
            "camera=(), microphone=(), geolocation=(), payment=()",
        ),
        ("vary", "Origin, Cookie, Accept-Encoding"),
        ("x-request-id", "reader-id"),
    ] {
        assert_eq!(fields[name], value, "{name}");
    }
    assert_eq!(
        fields[header::LOCATION],
        format!(
            "{}/mokly-viewer/deployment.json",
            locations().session(BRANCH)
        ),
    );
    for name in [
        "access-control-allow-origin",
        "access-control-allow-credentials",
        "access-control-max-age",
        "set-cookie",
        "x-serve-secret",
    ] {
        assert_eq!(fields.get(name), None, "{name}");
    }
    assert!(
        fields[header::CONTENT_SECURITY_POLICY]
            .to_str()
            .unwrap()
            .ends_with(APP)
    );
    assert_eq!(to_bytes(response.into_body(), 1024).await.unwrap(), "reply");
}

#[tokio::test]
async fn session_proxy_normalizes_local_locations_and_preserves_head_status() {
    let replica = Unimock::new(
        ReplicaScreenClientMock::send
            .some_call(matching!(_, _, _))
            .answers(&|_, _, _, _| {
                Box::pin(async {
                    Ok(Response::builder()
                        .status(307)
                        .header(header::CONTENT_LENGTH, "5")
                        .header(header::LOCATION, "https://other.example/")
                        .header(header::LOCATION, "//other.example/")
                        .header(header::LOCATION, r"/\other.example/")
                        .header(header::LOCATION, "/\t/other.example/")
                        .header(header::LOCATION, "/..//other.example/")
                        .header(header::LOCATION, "worker.js?mode=screen#example")
                        .body(body(b"reply"))
                        .unwrap())
                })
            }),
    );
    let router = build_router(authorized(), replica);
    let response = router
        .clone()
        .oneshot(
            request(Method::HEAD, "http://127.0.0.1:8080/nested/")
                .header(header::COOKIE, COOKIE)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::TEMPORARY_REDIRECT);
    let origin = locations().session(BRANCH);
    assert_eq!(
        response
            .headers()
            .get_all(header::LOCATION)
            .iter()
            .map(|value| value.to_str().unwrap())
            .collect::<Vec<_>>(),
        [
            format!("{origin}//other.example/"),
            format!("{origin}/nested/worker.js?mode=screen#example"),
        ],
    );
    assert_eq!(response.headers()[header::CONTENT_LENGTH], "5");
    assert_eq!(
        to_bytes(response.into_body(), 1024).await.unwrap(),
        Bytes::new()
    );
}

#[tokio::test]
async fn session_proxy_allows_ordinary_workers() {
    let replica = Unimock::new(
        ReplicaScreenClientMock::send
            .some_call(matching!(&ADDRESS, &LINK, _))
            .answers(&|_, _, _, request| {
                assert_eq!(request.path_and_query().as_str(), "/worker.js");
                Box::pin(async { Ok(Response::new(body(b"script"))) })
            }),
    );
    let response = build_router(authorized(), replica)
        .oneshot(
            request(Method::GET, "/worker.js")
                .header(header::COOKIE, COOKIE)
                .header("sec-fetch-dest", "worker")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        to_bytes(response.into_body(), 1024).await.unwrap(),
        "script"
    );
}

#[tokio::test]
async fn session_proxy_unreachable_replica_returns_service_unavailable() {
    let replica = Unimock::new(
        ReplicaScreenClientMock::send
            .some_call(matching!(_, _, _))
            .answers(&|_, _, _, _| Box::pin(async { Err(ScreenError::Unreachable) })),
    );
    let router = build_router(authorized(), replica);
    let response = router
        .clone()
        .oneshot(
            request(Method::GET, "/")
                .header(header::COOKIE, COOKIE)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    let body = to_bytes(response.into_body(), 1024).await.unwrap();
    let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(body["error"]["reason"], "unavailable");
}
