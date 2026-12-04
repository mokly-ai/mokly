//! Socket close rules and clocks for both link roles.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::pin::Pin;
use std::task::{Context, Poll};
use std::time::Duration;

use bytes::Bytes;
use futures_util::future::BoxFuture;
use futures_util::{Sink, SinkExt, Stream, StreamExt, poll};
use http::Request;
use http_body_util::BodyExt;
use mokly_link::host::{Host, LinkHost};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine};
use mokly_link::socket::{self, CloseCode, LinkEnd, Lost, Message, Socket, SocketError};
use tokio::io::duplex;
use tokio::sync::mpsc;
use tokio::time::{Instant, sleep_until};
use tokio_websockets::{ClientBuilder, Config, ServerBuilder, WebSocketStream};

use support::{Handler, board, full, pair};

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
        for (message, fragment, expected) in [
            (tokio_websockets::Message::text("text"), 1024 * 1024, 1003),
            (
                tokio_websockets::Message::binary(vec![0; 1024 * 1024 + 1]),
                2 * 1024 * 1024,
                1009,
            ),
            (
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
                    while let Some(Ok(message)) = receive.next().await {
                        if let Some((code, _)) = message.as_close() {
                            return Some(u16::from(code));
                        }
                    }
                    None
                });
                code
            };
            let (end, code) = tokio::join!(end, peer);
            assert_eq!(code, Some(expected), "{receiver:?}, frame size {fragment}");
            assert_eq!(local_close_code(end), Some(expected));
        }
    }
}

#[tokio::test]
async fn both_roles_enforce_message_size_on_adapted_sockets() {
    for receiver in [Receiver::Host, Receiver::Machine] {
        let (socket, send, mut receive) = socket_fixture();
        let mut end = receiver.run(socket).await;
        send.send(Message::Binary(Bytes::from(vec![0; 1024 * 1024 + 1])))
            .unwrap();
        assert_eq!(
            local_close_code(end.as_mut().await),
            Some(1009),
            "{receiver:?}"
        );
        assert_eq!(close_codes(&mut receive), [1009]);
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
async fn host_pings_every_twenty_five_seconds_and_closes_at_sixty_without_pong() {
    let start = Instant::now();
    let (socket, _send_to_host, mut receive) = socket_fixture();
    let mut end = Receiver::Host.run(socket).await;

    sleep_until(start + Duration::from_secs(24)).await;
    assert_eq!(ping_count(&mut receive), 0);
    sleep_until(start + Duration::from_millis(25_001)).await;
    assert_eq!(ping_count(&mut receive), 1);
    sleep_until(start + Duration::from_millis(50_001)).await;
    assert_eq!(ping_count(&mut receive), 1);
    sleep_until(start + Duration::from_millis(59_999)).await;
    assert_eq!(poll!(&mut end), Poll::Pending);
    sleep_until(start + Duration::from_millis(60_001)).await;
    assert!(
        matches!(poll!(&mut end), Poll::Ready(LinkEnd::Closed(close)) if close.code == CloseCode(4408))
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

fn ping_count(receive: &mut mpsc::UnboundedReceiver<Message>) -> usize {
    std::iter::from_fn(|| receive.try_recv().ok())
        .filter(|message| matches!(message, Message::Ping(_)))
        .count()
}

fn close_codes(receive: &mut mpsc::UnboundedReceiver<Message>) -> Vec<u16> {
    std::iter::from_fn(|| receive.try_recv().ok())
        .filter_map(|message| match message {
            Message::Close(Some(close)) => Some(close.code.0),
            _ => None,
        })
        .collect()
}

struct RecordedSocket {
    inbound: mpsc::UnboundedReceiver<Message>,
    outbound: mpsc::UnboundedSender<Message>,
}

fn socket_fixture() -> (
    Box<dyn Socket>,
    mpsc::UnboundedSender<Message>,
    mpsc::UnboundedReceiver<Message>,
) {
    let (to_link, inbound) = mpsc::unbounded_channel();
    let (outbound, from_link) = mpsc::unbounded_channel();
    (
        Box::new(RecordedSocket { inbound, outbound }),
        to_link,
        from_link,
    )
}

impl Stream for RecordedSocket {
    type Item = Result<Message, SocketError>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        let read = self.inbound.poll_recv(cx);
        if let Poll::Ready(Some(Message::Ping(bytes))) = &read {
            self.outbound.send(Message::Pong(bytes.clone())).unwrap();
        }
        read.map(|message| message.map(Ok))
    }
}

impl Sink<Message> for RecordedSocket {
    type Error = SocketError;

    fn poll_ready(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        Poll::Ready(Ok(()))
    }

    fn start_send(self: Pin<&mut Self>, message: Message) -> Result<(), SocketError> {
        self.outbound.send(message).unwrap();
        Ok(())
    }

    fn poll_flush(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        Poll::Ready(Ok(()))
    }

    fn poll_close(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        Poll::Ready(Ok(()))
    }
}
