//! Incremental event stream delivery at the session host.

use std::pin::pin;
use std::sync::{Arc, Mutex};

use axum::body::{Body, Bytes};
use axum::http::{HeaderMap, Method, Response, StatusCode, header};
use futures_util::poll;
use http_body::Frame;
use http_body_util::{BodyExt, StreamBody};
use mkc_session_host::replica_client::ReplicaScreenClientMock;
use tokio::sync::{mpsc, oneshot};
use tokio_stream::wrappers::ReceiverStream;
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use super::session_fixture::{COOKIE, authorized, build_router, request};

#[tokio::test]
async fn session_event_stream_delivers_each_part_before_the_next_part_and_drops_trailers() {
    let (frames, stream) = mpsc::channel(2);
    let (ready, produced) = oneshot::channel();
    let answer = Mutex::new(Some((
        ready,
        StreamBody::new(ReceiverStream::new(stream)).boxed_unsync(),
    )));
    let replica = Unimock::new(
        ReplicaScreenClientMock::send
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, _, _, _| {
                let (ready, body) = answer.lock().unwrap().take().unwrap();
                Box::pin(async move {
                    ready.send(()).unwrap();
                    Ok(Response::builder()
                        .header(header::CONTENT_TYPE, "text/event-stream")
                        .body(body)
                        .unwrap())
                })
            })),
    );
    let router = build_router(authorized(), replica);
    let mut response = pin!(
        router.oneshot(
            request(Method::GET, "/mokly-viewer/events")
                .header(header::COOKIE, COOKIE)
                .body(Body::empty())
                .unwrap()
        )
    );
    let mut response = tokio::select! {
        biased;
        response = response.as_mut() => response.unwrap(),
        _ = produced => match poll!(response.as_mut()) {
            std::task::Poll::Ready(response) => response.unwrap(),
            std::task::Poll::Pending => panic!("response headers must arrive before the replica sends any body data"),
        },
    };
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(
        response.headers()[header::CONTENT_TYPE],
        "text/event-stream"
    );
    let body = response.body_mut();
    for bytes in [b"event: notice\n".as_slice(), b"data: ready\n\n".as_slice()] {
        let mut next = pin!(body.frame());
        assert!(poll!(next.as_mut()).is_pending());
        frames
            .try_send(Ok(Frame::data(Bytes::from_static(bytes))))
            .unwrap();
        assert_eq!(next.await.unwrap().unwrap().into_data().unwrap(), bytes);
    }
    let mut trailers = HeaderMap::new();
    trailers.insert(header::SET_COOKIE, "serve=trailer".parse().unwrap());
    frames.try_send(Ok(Frame::trailers(trailers))).unwrap();
    drop(frames);
    assert!(body.frame().await.is_none());
}
