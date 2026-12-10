//! The internal screen route parses the raw path and sends only to held sockets.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use axum::http::{Method, Request, Response, StatusCode};
use bytes::Bytes;
use http_body_util::{BodyExt, Full};
use mokly_link::host::{ChannelError, HostLinkMock};
use tokio::sync::mpsc;
use unimock::{MockFn, Unimock, matching};

use super::super::test_support::{LINK, empty_body, held, state};

#[tokio::test]
async fn internal_screen_restores_connect_and_removes_the_method_field() {
    let (observed, mut requests) = mpsc::unbounded_channel();
    let link = Unimock::new(
        HostLinkMock::screen
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, request| {
                observed.send(request).unwrap();
                Box::pin(async { Ok(Response::new(empty_body())) })
            })),
    );
    let state = state(Unimock::new(()));
    assert!(state.registry.insert(held(), Arc::new(link)).is_some());
    let request = Request::post(format!("/links/{LINK}/screen/"))
        .header("mokly-screen-method", "CONNECT")
        .body(empty_body())
        .unwrap();

    let response = state.internal_screen(request).await;
    assert_eq!(response.status(), StatusCode::OK);
    let seen = requests.try_recv().unwrap();
    assert_eq!(seen.method(), Method::CONNECT);
    assert_eq!(seen.headers().get("mokly-screen-method"), None);
}

#[tokio::test]
async fn internal_screen_rejects_the_method_field_on_the_wrong_method_or_value() {
    let state = state(Unimock::new(()));
    for (method, values) in [
        (Method::POST, &["GET"][..]),
        (Method::HEAD, &["CONNECT"][..]),
        (Method::POST, &["CONNECT", "GET"][..]),
    ] {
        let mut request = Request::builder()
            .method(method.clone())
            .uri(format!("/links/{LINK}/screen/"));
        for value in values {
            request = request.header("mokly-screen-method", *value);
        }
        let response = state
            .internal_screen(request.body(empty_body()).unwrap())
            .await;
        assert_eq!(
            response.status(),
            StatusCode::BAD_REQUEST,
            "{method} {values:?}"
        );
        assert_eq!(
            response.headers()["mokly-screen-error"],
            "invalid",
            "{method} {values:?}"
        );
    }
}

#[tokio::test]
async fn internal_screen_without_a_local_socket_marks_not_held() {
    let state = state(Unimock::new(()));
    let request = Request::get(format!("/links/{LINK}/screen/"))
        .body(empty_body())
        .unwrap();
    let response = state.internal_screen(request).await;
    assert_eq!(response.status(), StatusCode::MISDIRECTED_REQUEST);
    assert_eq!(response.headers()["mokly-screen-error"], "not-held");
}

#[tokio::test]
async fn internal_screen_marks_a_malformed_path_or_id_invalid() {
    let state = state(Unimock::new(()));
    for path in [
        "/links/bad-id/screen/".into(),
        format!("/links/{LINK}/screens/"),
        format!("/links/{LINK}/screen?x=1"),
        format!("/links/{LINK}/screen%2Fread"),
    ] {
        let response = state
            .internal_screen(Request::get(&path).body(empty_body()).unwrap())
            .await;
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{path}");
        assert_eq!(
            response.headers()["mokly-screen-error"],
            "invalid",
            "{path}"
        );
    }
}

#[tokio::test]
async fn internal_screen_keeps_the_encoded_path_and_removes_machine_error_markers() {
    let (observed, mut requests) = mpsc::unbounded_channel();
    let link = Unimock::new(
        HostLinkMock::screen
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, request| {
                observed.send(request).unwrap();
                Box::pin(async {
                    let body = Full::new(Bytes::from_static(b"machine answer"))
                        .map_err(|never| match never {})
                        .boxed_unsync();
                    Ok(Response::builder()
                        .status(503)
                        .header("mokly-screen-error", "closed")
                        .header("mokly-screen-error", "not-held")
                        .header("x-from-machine", "serve")
                        .body(body)
                        .unwrap())
                })
            })),
    );
    let state = state(Unimock::new(()));
    assert!(state.registry.insert(held(), Arc::new(link)).is_some());
    let request = Request::patch(format!("/links/{LINK}/screen/a%2fb//%2E%2E?key=%2B+%25"))
        .header("authorization", "Bearer reader")
        .header("if-none-match", r#""cache""#)
        .body(empty_body())
        .unwrap();

    let response = state.internal_screen(request).await;

    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(response.headers().get("mokly-screen-error"), None);
    assert_eq!(response.headers()["x-from-machine"], "serve");
    assert_eq!(
        response.into_body().collect().await.unwrap().to_bytes(),
        "machine answer"
    );
    let seen = requests.try_recv().unwrap();
    assert_eq!(seen.method(), Method::PATCH);
    assert_eq!(
        seen.uri().path_and_query().unwrap().as_str(),
        "/a%2fb//%2E%2E?key=%2B+%25"
    );
    assert_eq!(seen.headers()["if-none-match"], r#""cache""#);
    assert_eq!(seen.headers().get("authorization"), None);
}

#[tokio::test]
async fn internal_screen_maps_closed_and_failed_socket_requests() {
    let state = state(Unimock::new(()));
    for (closed, status, marker) in [
        (true, StatusCode::SERVICE_UNAVAILABLE, "closed"),
        (false, StatusCode::BAD_GATEWAY, "failed"),
    ] {
        let link = Unimock::new(HostLinkMock::screen.some_call(matching!(_)).answers_arc(
            Arc::new(move |_, _| {
                let error = if closed {
                    ChannelError::Closed
                } else {
                    ChannelError::Http2
                };
                Box::pin(async move { Err(error) })
            }),
        ));
        let entry = state.registry.insert(held(), Arc::new(link)).unwrap();
        let request = Request::get(format!("/links/{LINK}/screen/"))
            .body(empty_body())
            .unwrap();
        let response = state.internal_screen(request).await;
        assert_eq!(response.status(), status);
        assert_eq!(response.headers()["mokly-screen-error"], marker);
        state.registry.remove(&entry);
    }
}
