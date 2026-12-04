//! Stream runner bytes, status lines, and screen bodies between both roles.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::io::ErrorKind;
use std::pin::pin;
use std::task::Poll;

use bytes::Bytes;
use futures_util::{StreamExt, poll, stream};
use http::{Method, Request, Response, StatusCode, Version};
use http_body_util::BodyExt;
use mokly_link::host::ChannelError;
use mokly_link::wire::status::{ServeSource, ServeState, StatusLine};
use mokly_link::wire::{Branch, CliVersion};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::mpsc;

use support::{Handler, from_chunks, pair};

#[tokio::test]
async fn runner_is_full_duplex_and_reopens_after_response_eof() {
    let (handler, mut channels) = Handler::echo();
    let pair = pair(handler).await;
    let mut host = pair.host.link.open_runner().await.unwrap();
    let mut machine = channels.recv().await.unwrap();
    assert_eq!(
        pair.host.link.open_runner().await.err(),
        Some(ChannelError::Refused {
            status: StatusCode::CONFLICT
        }),
    );

    host.writer.write_all(b"command").await.unwrap();
    machine.writer.write_all(b"event").await.unwrap();
    let (mut command, mut event) = ([0; 7], [0; 5]);
    machine.reader.read_exact(&mut command).await.unwrap();
    host.reader.read_exact(&mut event).await.unwrap();
    assert_eq!(&command, b"command");
    assert_eq!(&event, b"event");

    machine.writer.shutdown().await.unwrap();
    assert_eq!(host.reader.read(&mut [0; 1]).await.unwrap(), 0);
    let mut reopened = pair.host.link.open_runner().await.unwrap();
    let mut accepted = channels.recv().await.unwrap();
    reopened.writer.write_all(b"new").await.unwrap();
    let mut bytes = [0; 3];
    accepted.reader.read_exact(&mut bytes).await.unwrap();
    assert_eq!(&bytes, b"new");
    let mut byte = [0; 1];
    let result = poll!(pin!(machine.reader.read(&mut byte)));
    assert!(
        matches!(result, Poll::Ready(Ok(0))),
        "the previous machine runner reader still accepts commands: {result:?}"
    );
    let error = host.writer.write_all(&[0; 32 * 1024]).await.unwrap_err();
    assert_eq!(error.kind(), ErrorKind::BrokenPipe);
}

#[tokio::test]
async fn status_starts_with_current_lines_and_sends_updates_in_order() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let branch = Branch::new("new-branch").unwrap();
    pair.status.set_branch(Some(branch.clone()));
    let mut status = pair.host.link.open_status().await.unwrap();
    assert_eq!(
        pair.host.link.open_status().await.err(),
        Some(ChannelError::Refused {
            status: StatusCode::CONFLICT
        }),
    );
    assert_eq!(
        status.next().await,
        Some(StatusLine::Serve(ServeState::Starting))
    );
    assert_eq!(status.next().await, Some(StatusLine::Branch(Some(branch))));

    let ready = ServeState::Ready {
        source: ServeSource::Bundled,
        version: CliVersion::new("1.2.3").unwrap(),
    };
    pair.status.set_serve(ready.clone());
    pair.status.set_branch(None);
    pair.status.set_serve(ServeState::Stopped {
        retry_in_seconds: 4,
    });
    assert_eq!(status.next().await, Some(StatusLine::Serve(ready)));
    assert_eq!(status.next().await, Some(StatusLine::Branch(None)));
    assert_eq!(
        status.next().await,
        Some(StatusLine::Serve(ServeState::Stopped {
            retry_in_seconds: 4
        }))
    );
}

#[tokio::test]
async fn slow_status_reader_recovers_current_state_after_queue_overflow() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let mut lines = pair.host.link.open_status().await.unwrap();
    assert_eq!(
        lines.next().await,
        Some(StatusLine::Serve(ServeState::Starting))
    );
    assert_eq!(
        lines.next().await,
        Some(StatusLine::Branch(Some(Branch::new("main").unwrap())))
    );

    for index in 0..1000 {
        pair.status
            .set_branch(Some(Branch::new(format!("branch-{index}")).unwrap()));
    }
    pair.status.goodbye();
    pair.closer.close();
    let mut latest_branch = None;
    let mut count = 0;
    loop {
        let next = lines.next().await;
        assert_ne!(next, None, "the link closed before delivering goodbye");
        match next.unwrap() {
            StatusLine::Goodbye => break,
            StatusLine::Branch(branch) => latest_branch = branch,
            StatusLine::Serve(_) => {}
        }
        count += 1;
    }
    assert!(
        count < 1000,
        "the slow status subscriber retained every update"
    );
    assert_eq!(
        latest_branch.as_ref().map(Branch::as_str),
        Some("branch-999")
    );
}

#[tokio::test]
async fn screen_preserves_request_and_response_while_both_bodies_stream() {
    let (observed, mut request_metadata) = mpsc::channel(1);
    let (handler, _) = Handler::with_screen(move |request| {
        let observed = observed.clone();
        Box::pin(async move {
            let (parts, body) = request.into_parts();
            observed.send(parts).await.unwrap();
            Response::builder()
                .status(201)
                .header("x-machine", "screen")
                .body(body)
                .unwrap()
        })
    });
    let pair = pair(handler).await;
    let (write, read) = mpsc::channel(1);
    let body = from_chunks(stream::unfold(read, |mut read| async move {
        read.recv().await.map(|bytes| (bytes, read))
    }));
    let request = Request::post("https://reader.example/screen?id=one%2Ftwo")
        .header("x-reader", "request")
        .body(body)
        .unwrap();
    let mut response = pair.host.link.screen(request).await.unwrap();
    let received = request_metadata.recv().await.unwrap();
    assert_eq!(received.method, Method::POST);
    assert_eq!(received.uri, "http://serve/screen?id=one%2Ftwo");
    assert_eq!(received.version, Version::HTTP_2);
    assert_eq!(&received.headers["x-reader"], "request");
    assert_eq!(response.status(), StatusCode::CREATED);
    assert_eq!(&response.headers()["x-machine"], "screen");

    write.send(Bytes::from_static(b"first")).await.unwrap();
    assert_eq!(
        response
            .body_mut()
            .frame()
            .await
            .unwrap()
            .unwrap()
            .into_data()
            .unwrap(),
        b"first"[..]
    );
    write.send(Bytes::from_static(b"second")).await.unwrap();
    drop(write);
    assert_eq!(
        response.into_body().collect().await.unwrap().to_bytes(),
        b"second"[..]
    );
}
