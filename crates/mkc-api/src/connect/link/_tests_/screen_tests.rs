//! Allowed screen inputs and routing outcomes for held and remote links.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use axum::http::{HeaderMap, HeaderValue, Method, Request, Response};
use bytes::Bytes;
use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mkc_session_host::replica_client::ReplicaScreenClientMock;
use mkc_store_interface::connect_socket::LinkRoute;
use mokly_link::host::HostLinkMock;
use tokio::sync::mpsc;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, REPLICA, SANDBOX, address, empty_body, held, state};
use super::{ScreenError, ScreenRequest};

#[tokio::test]
async fn local_screen_forwards_only_allowed_values_in_order_and_data_frames() {
    let (observed, mut received) = mpsc::unbounded_channel();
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
    let mut trailers = HeaderMap::new();
    trailers.insert("x-csrf-token", HeaderValue::from_static("reader"));
    trailers.insert("x-checksum", HeaderValue::from_static("checksum"));
    let body = StreamBody::new(stream::iter([
        Ok(Frame::data(Bytes::from_static(b"first"))),
        Ok(Frame::data(Bytes::from_static(b"second"))),
        Ok(Frame::trailers(trailers)),
    ]))
    .boxed_unsync();
    let mut request = Request::patch("https://outer.test/screen%2Ffoo?name=%2b+bar")
        .body(body)
        .unwrap();
    let allowed = [
        ("accept-encoding", ["br", "gzip"]),
        ("content-length", ["11", "11"]),
        ("content-type", ["application/json", "text/plain"]),
        ("if-none-match", [r#""first""#, r#""second""#]),
        ("origin", ["https://one.test", "https://two.test"]),
        ("x-mokly-render-token", ["first", "second"]),
    ];
    for (name, values) in allowed {
        for value in values {
            request
                .headers_mut()
                .append(name, HeaderValue::from_static(value));
        }
    }
    for name in [
        "authorization",
        "cookie",
        "x-csrf-token",
        "forwarded",
        "x-forwarded-for",
        "x-forwarded-host",
        "x-forwarded-proto",
        "x-forwarded-other",
        "x-real-ip",
        "proxy-authorization",
        "proxy-custom",
        "host",
        "keep-alive",
        "transfer-encoding",
        "upgrade",
        "trailer",
        "x-private",
        "x-screen-option",
        "accept",
        "range",
        "if-modified-since",
        "if-range",
        "last-event-id",
        "access-control-request-method",
        "access-control-request-headers",
        "mokly-screen-error",
    ] {
        request
            .headers_mut()
            .insert(name, HeaderValue::from_static("reader"));
    }
    request
        .headers_mut()
        .insert("connection", HeaderValue::from_static("TE, x-private"));
    request
        .headers_mut()
        .insert("te", HeaderValue::from_static("trailers"));

    state
        .screen(LINK, ScreenRequest::new(request).unwrap())
        .await
        .unwrap();
    let (parts, mut body) = received.try_recv().unwrap().into_parts();
    assert_eq!(
        (parts.method, parts.uri.path_and_query().unwrap().as_str()),
        (Method::PATCH, "/screen%2Ffoo?name=%2b+bar")
    );
    let mut names = parts
        .headers
        .keys()
        .map(|name| name.as_str())
        .collect::<Vec<_>>();
    names.sort_unstable();
    let mut expected_names = allowed.map(|(name, _)| name);
    expected_names.sort_unstable();
    assert_eq!(names, expected_names);
    for (name, values) in allowed {
        let actual = parts
            .headers
            .get_all(name)
            .iter()
            .map(|value| value.to_str().unwrap())
            .collect::<Vec<_>>();
        assert_eq!(actual, values, "{name}");
    }
    let mut frames = Vec::new();
    while let Some(frame) = body.frame().await {
        frames.push(frame.unwrap().into_data().ok());
    }
    assert_eq!(
        frames,
        [
            Some(Bytes::from_static(b"first")),
            Some(Bytes::from_static(b"second"))
        ]
    );
}

#[tokio::test]
async fn remote_screen_sends_once_to_the_stored_address() {
    let mut state = state(Unimock::new(
        LinkRecordsMock::route
            .some_call(matching!(&LINK))
            .returns(Ok(Some(LinkRoute {
                replica_id: SANDBOX,
                address: Some(address()),
            }))),
    ));
    let (sent, mut received) = mpsc::unbounded_channel();
    state.replica_client = Arc::new(Unimock::new(
        ReplicaScreenClientMock::send
            .some_call(matching!(_, &LINK, _))
            .answers_arc(Arc::new(move |_, address, _, request| {
                sent.send((address, request.path_and_query().to_string()))
                    .unwrap();
                Box::pin(async { Err(ScreenError::Closed) })
            }))
            .once(),
    ));

    let result = state.screen(LINK, screen_request()).await;
    assert_eq!(result.err(), Some(ScreenError::Closed));
    assert_eq!(
        received.try_recv().ok(),
        Some((address(), "/screen?x=%2F".into()))
    );
}

#[tokio::test]
async fn screen_without_a_route_is_offline() {
    let state = state(Unimock::new(
        LinkRecordsMock::route
            .some_call(matching!(&LINK))
            .returns(Ok(None)),
    ));
    assert_eq!(
        state.screen(LINK, screen_request()).await.err(),
        Some(ScreenError::Offline)
    );
}

#[tokio::test]
async fn screen_for_this_replica_without_a_socket_is_not_held() {
    let state = state(Unimock::new(
        LinkRecordsMock::route
            .some_call(matching!(&LINK))
            .returns(Ok(Some(LinkRoute {
                replica_id: REPLICA,
                address: Some(address()),
            }))),
    ));
    assert_eq!(
        state.screen(LINK, screen_request()).await.err(),
        Some(ScreenError::NotHeld)
    );
}

#[tokio::test]
async fn screen_for_a_remote_replica_without_an_address_is_unreachable() {
    let state = state(Unimock::new(
        LinkRecordsMock::route
            .some_call(matching!(&LINK))
            .returns(Ok(Some(LinkRoute {
                replica_id: SANDBOX,
                address: None,
            }))),
    ));
    assert_eq!(
        state.screen(LINK, screen_request()).await.err(),
        Some(ScreenError::Unreachable)
    );
}

fn screen_request() -> ScreenRequest {
    ScreenRequest::new(Request::get("/screen?x=%2F").body(empty_body()).unwrap()).unwrap()
}
