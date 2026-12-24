//! Socket close rules and clocks for both link roles.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::task::Poll;
use std::time::Duration;

use bytes::Bytes;
use futures_util::future::BoxFuture;
use futures_util::{SinkExt, StreamExt, poll};
use http::Request;
use http_body_util::BodyExt;
use mokly_link::host::{Host, LinkHost};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine};
use mokly_link::socket::{self, CloseCode, LinkEnd, Lost, Message, Socket};
use tokio::io::duplex;
use tokio::sync::mpsc;
use tokio::time::{Instant, sleep_until};
use tokio_websockets::{ClientBuilder, Config, ServerBuilder, WebSocketStream};

use support::recorded_socket::{socket_fixture, take_pings};
use support::{Handler, board, full, idle_barrier, pair};

#[derive(Clone, Copy, Debug)]
enum Receiver {
    Host,
    Machine,
}

impl Receiver {
    async fn run(self, socket: Box<dyn Socket>) -> BoxFuture<'static, LinkEnd> {
        match self {
            Self::Host => LinkHost.connect(socket).await.unwrap().ended,
            Self::Machine => {
                let (handler, _) = Handler::echo();
                LinkMachine.serve(socket, handler, board(), LinkCloser::new())
            }
        }
    }
}

#[tokio::test]
async fn both_roles_close_on_text_and_oversized_websocket_messages() {
    for receiver in [Receiver::Host, Receiver::Machine] {
        for (case, message, fragment, expected) in [
            (
                "text",
                tokio_websockets::Message::text("text"),
                1024 * 1024,
                1003,
            ),
            (
                "oversized text",
                tokio_websockets::Message::text("a".repeat(1024 * 1024 + 1)),
                2 * 1024 * 1024,
                1009,
            ),
            (
                "oversized binary",
                tokio_websockets::Message::binary(vec![0; 1024 * 1024 + 1]),
                2 * 1024 * 1024,
                1009,
            ),
            (
                "fragmented oversized binary",
                tokio_websockets::Message::binary(vec![0; 1024 * 1024 + 1]),
                512 * 1024,
                1009,
            ),
        ] {
            let (io, peer) = duplex(2 * 1024 * 1024);
            let config = Config::default().frame_size(fragment);
            let (local, peer): (_, WebSocketStream<_>) = match receiver {
                Receiver::Host => (
                    socket::server(io),
                    ClientBuilder::new().config(config).take_over(peer),
                ),
                Receiver::Machine => (
                    socket::client(io),
                    ServerBuilder::new().config(config).serve(peer),
                ),
            };
            let end = receiver.run(local).await;
            let (mut send, mut receive) = peer.split();
            let peer = async {
                let (_, code) = tokio::join!(send.send(message), async {
                    let mut received = None;
                    while let Some(Ok(message)) = receive.next().await {
                        if let Some((code, _)) = message.as_close() {
                            received = Some(u16::from(code));
                        }
                    }
                    received
                });
                code
            };
            let (end, code) = tokio::join!(end, peer);
            assert_eq!(
                code,
                Some(expected),
                "{receiver:?}, {case}, frame size {fragment}"
            );
            assert_eq!(local_close_code(end), Some(expected));
        }
    }
}

#[tokio::test(start_paused = true)]
async fn both_roles_enforce_message_size_on_adapted_sockets() {
    let payload = Bytes::from(vec![0; 1024 * 1024 + 1]);
    for receiver in [Receiver::Host, Receiver::Machine] {
        for (case, message) in [
            ("binary", Message::Binary(payload.clone())),
            ("ping", Message::Ping(payload.clone())),
        ] {
            let (socket, send, mut receive) = socket_fixture();
            let end = tokio::spawn(receiver.run(socket).await);
            send.send(message).unwrap();

            idle_barrier().await;
            assert_eq!(
                end.is_finished(),
                matches!(receiver, Receiver::Machine),
                "{receiver:?}, {case}: only the host waits for the close reply"
            );
            let _ = send.send(Message::Close(None));
            idle_barrier().await;
            assert!(
                end.is_finished(),
                "{receiver:?} stayed open after an oversized {case}"
            );
            assert_eq!(
                local_close_code(end.await.unwrap()),
                Some(1009),
                "{receiver:?}, {case}"
            );
            assert_eq!(close_codes(&mut receive), [1009]);
        }
    }
}

#[tokio::test(start_paused = true)]
async fn ping_and_pong_keep_a_working_link_open_past_sixty_seconds() {
    let (handler, _) = Handler::echo();
    let pair = pair(handler).await;
    let _status = pair.host.link.open_status().await.unwrap();
    sleep_until(Instant::now() + Duration::from_secs(75)).await;
    let response = pair
        .host
        .link
        .screen(Request::post("/echo").body(full(b"still open")).unwrap())
        .await;
    let result = match response {
        Ok(response) => response
            .into_body()
            .collect()
            .await
            .ok()
            .map(|body| body.to_bytes()),
        Err(_) => None,
    };
    assert_eq!(result, Some(Bytes::from_static(b"still open")));
}

#[tokio::test(start_paused = true)]
async fn host_pings_every_twenty_five_seconds_and_ignores_unsolicited_pongs() {
    let start = Instant::now();
    let (socket, send_to_host, mut receive) = socket_fixture();
    let mut end = Receiver::Host.run(socket).await;

    sleep_until(start + Duration::from_secs(24)).await;
    assert_eq!(take_pings(&mut receive).len(), 0);
    sleep_until(start + Duration::from_millis(25_001)).await;
    let pings = take_pings(&mut receive);
    assert_eq!(pings.len(), 1);
    let mut unsolicited = pings[0].to_vec();
    *unsolicited.last_mut().expect("a ping payload") ^= 1;
    send_to_host
        .send(Message::Pong(unsolicited.into()))
        .unwrap();
    sleep_until(start + Duration::from_millis(50_001)).await;
    assert_eq!(take_pings(&mut receive).len(), 1);
    sleep_until(start + Duration::from_millis(59_999)).await;
    assert_eq!(poll!(&mut end), Poll::Pending);
    sleep_until(start + Duration::from_millis(60_001)).await;
    let outcome = poll!(&mut end);
    assert!(
        matches!(&outcome, Poll::Ready(LinkEnd::Closed(close)) if close.code == CloseCode(4408)),
        "expected close 4408 at the original deadline, got {outcome:?}"
    );
    assert_eq!(close_codes(&mut receive), [4408]);
}

#[tokio::test(start_paused = true)]
async fn machine_drops_idle_socket_at_sixty_seconds_without_a_close_frame() {
    let start = Instant::now();
    let (socket, _send_to_machine, mut receive) = socket_fixture();
    let mut end = Receiver::Machine.run(socket).await;
    assert_eq!(poll!(&mut end), Poll::Pending);

    sleep_until(start + Duration::from_millis(59_999)).await;
    assert_eq!(poll!(&mut end), Poll::Pending);
    sleep_until(start + Duration::from_secs(60)).await;
    assert_eq!(poll!(&mut end), Poll::Ready(LinkEnd::Lost(Lost::Idle)));
    assert_eq!(close_codes(&mut receive), [0_u16; 0]);
}

fn local_close_code(end: LinkEnd) -> Option<u16> {
    match end {
        LinkEnd::Closed(close) => Some(close.code.0),
        _ => None,
    }
}

fn close_codes(receive: &mut mpsc::UnboundedReceiver<Message>) -> Vec<u16> {
    std::iter::from_fn(|| receive.try_recv().ok())
        .filter_map(|message| match message {
            Message::Close(Some(close)) => Some(close.code.0),
            _ => None,
        })
        .collect()
}
