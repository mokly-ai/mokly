//! Screen requests keep their data and response trailer negotiation.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use axum::http::{HeaderMap, HeaderName, HeaderValue, Request, Response, header};
use bytes::Bytes;
use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mokly_link::host::HostLinkMock;
use tokio::sync::mpsc;
use unimock::{MockFn, Unimock, matching};

use super::super::test_support::{LINK, held, state};

const PRIVATE_HEADERS: [&str; 5] = [
    "x-csrf-token",
    "x-forwarded-for",
    "x-forwarded-host",
    "x-forwarded-proto",
    "x-real-ip",
];

#[tokio::test]
async fn screen_strips_reader_headers_and_request_trailers() {
    let (observed, mut received) = mpsc::unbounded_channel();
    let link = Unimock::new(
        HostLinkMock::screen
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, request| {
                let observed = observed.clone();
                Box::pin(async move {
                    let (parts, mut body) = request.into_parts();
                    let mut data = Vec::new();
                    let mut trailers = Vec::new();
                    while let Some(frame) = body.frame().await {
                        match frame.unwrap().into_data() {
                            Ok(bytes) => data.push(bytes),
                            Err(frame) => trailers.extend(frame.into_trailers().unwrap()),
                        }
                    }
                    observed.send((parts.headers, data, trailers)).unwrap();
                    Ok(Response::new(body))
                })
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
    let mut request = Request::post("/screen")
        .header(header::TE, "trailers")
        .header("x-screen-option", "test")
        .body(body)
        .unwrap();
    for name in PRIVATE_HEADERS {
        request
            .headers_mut()
            .insert(name, HeaderValue::from_static("reader"));
    }

    state.screen(LINK, request).await.unwrap();
    let (headers, data, trailers) = received.try_recv().unwrap();
    assert_eq!(
        data,
        [Bytes::from_static(b"first"), Bytes::from_static(b"second")]
    );
    assert_eq!(headers[header::TE], "trailers");
    assert_eq!(headers["x-screen-option"], "test");
    let leaked: Vec<_> = PRIVATE_HEADERS
        .into_iter()
        .filter(|name| headers.contains_key(*name))
        .collect();
    assert_eq!(
        (leaked, trailers),
        (
            Vec::<&str>::new(),
            Vec::<(Option<HeaderName>, HeaderValue)>::new()
        ),
    );
}
