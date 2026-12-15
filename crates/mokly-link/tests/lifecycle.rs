//! Request cancellation and whole-link lifetime.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::future::pending;
use std::time::Duration;

use bytes::Bytes;
use futures_util::{StreamExt, stream};
use http::{Request, Response};
use http_body_util::BodyExt;
use mokly_link::host::{ChannelError, Host, LinkHost};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine};
use mokly_link::socket::{self, LinkEnd};
use tokio::io::{AsyncReadExt, copy_bidirectional, duplex};
use tokio::sync::mpsc;
use tokio::time::{Instant, sleep_until};

use support::{Handler, board, empty, from_chunks, full, pair};

#[tokio::test(start_paused = true)]
async fn dropping_a_screen_response_cancels_its_body_and_keeps_the_link_open() {
    let (write, read) = mpsc::channel(1);
    let stream = parking_lot::Mutex::new(Some(read));
    let (handler, _) = Handler::with_screen(move |request| {
        let body = if request.uri().path() == "/live" {
            let read = stream.lock().take().unwrap();
            from_chunks(stream::unfold(read, |mut read| async move {
                read.recv().await.map(|chunk| (chunk, read))
            }))
        } else {
            full(b"available")
        };
        Box::pin(async { Response::new(body) })
    });
    let pair = pair(handler).await;
    write
        .send(Bytes::from_static(b"first event"))
        .await
        .unwrap();
    {
        let request = Request::get("/live").body(empty()).unwrap();
        let mut response = pair.host.link.screen(request).await.unwrap();
        let data = response
            .body_mut()
            .frame()
            .await
            .unwrap()
            .unwrap()
            .into_data()
            .unwrap();
        assert_eq!(data, b"first event"[..]);
    }

    sleep_until(Instant::now() + Duration::from_millis(1)).await;
    assert!(
        write.is_closed(),
        "the machine retained the cancelled screen body"
    );
    let request = Request::get("/next").body(empty()).unwrap();
    let response = pair.host.link.screen(request).await.unwrap();
    assert_eq!(
        response.into_body().collect().await.unwrap().to_bytes(),
        b"available"[..]
    );
}

#[tokio::test]
async fn dropping_the_socket_ends_both_roles_and_active_requests() {
    let (started, mut arrived) = mpsc::channel(1);
    let (handler, mut channels) = Handler::with_screen(move |_| {
        let started = started.clone();
        Box::pin(async move {
            started.send(()).await.unwrap();
            pending().await
        })
    });
    let (machine_io, mut a) = duplex(8 * 1024);
    let (host_io, mut b) = duplex(8 * 1024);
    let wire = tokio::spawn(async move { copy_bidirectional(&mut a, &mut b).await });
    let machine = tokio::spawn(LinkMachine.serve(
        socket::client(machine_io),
        handler,
        board(),
        LinkCloser::new(),
    ));
    let host = LinkHost.connect(socket::server(host_io)).await.unwrap();
    let mut runner = host.link.open_runner().await.unwrap();
    let _remote_runner = channels.recv().await.unwrap();
    let link = host.link.clone();
    let request = tokio::spawn(async move {
        link.screen(Request::get("/pending").body(empty()).unwrap())
            .await
    });

    arrived.recv().await.unwrap();
    wire.abort();
    assert!(wire.await.unwrap_err().is_cancelled());
    let mut byte = [0; 1];
    let (host_end, machine_end, response, read) =
        tokio::join!(host.ended, machine, request, runner.reader.read(&mut byte));
    assert!(matches!(host_end, LinkEnd::Lost(_)), "{host_end:?}");
    assert!(matches!(machine_end.unwrap(), LinkEnd::Lost(_)));
    assert!(matches!(read, Ok(0) | Err(_)), "{read:?}");
    assert!(matches!(
        response.unwrap(),
        Err(ChannelError::Closed | ChannelError::Http2)
    ));
}

#[tokio::test(start_paused = true)]
async fn dropping_the_host_end_future_stops_the_link() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let mut status = pair.host.link.open_status().await.unwrap();
    assert!(status.next().await.is_some());
    drop(pair.host.ended);
    sleep_until(Instant::now() + Duration::from_millis(1)).await;
    assert!(
        pair.machine.is_finished(),
        "the machine link is still running after the host end future was dropped"
    );
    assert!(matches!(pair.machine.await.unwrap(), LinkEnd::Lost(_)));
    let request = Request::get("/after-drop").body(empty()).unwrap();
    assert_eq!(
        pair.host.link.screen(request).await.err(),
        Some(ChannelError::Closed)
    );
}
