//! The heartbeat deadline bounds every part of a local close.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::pin::Pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::{Context, Poll};
use std::time::Duration;

use futures_util::{Sink, Stream, poll};
use mokly_link::host::{Host, HostClose, LinkHost};
use mokly_link::socket::{self, CloseCode, LinkEnd, Lost, Message, Socket, SocketError};
use tokio::io::duplex;
use tokio::sync::mpsc;
use tokio::time::{Instant, sleep_until};

use support::recorded_socket::{socket_fixture, take_pings};
use support::{Handler, idle_barrier, pair_with_sockets, publish_branch_lines};

#[tokio::test(start_paused = true)]
async fn blocked_pong_close_ends_immediately_at_the_pong_deadline() {
    let start = Instant::now();
    let (_send, peer) = blocked_peer();
    let mut host = LinkHost.connect(Box::new(peer)).await.unwrap();

    sleep_until(start + Duration::from_millis(59_999)).await;
    assert_eq!(poll!(&mut host.ended), Poll::Pending);
    sleep_until(start + Duration::from_millis(60_001)).await;
    assert_eq!(poll!(&mut host.ended), Poll::Ready(timed_out(4408)));
}

#[tokio::test(start_paused = true)]
async fn blocked_host_close_keeps_the_pong_deadline_at_close_start() {
    let start = Instant::now();
    let (socket, send, mut receive) = socket_fixture();
    let blocked = Arc::new(AtomicBool::new(false));
    let peer = BlockWrites {
        socket,
        blocked: blocked.clone(),
    };
    let mut host = LinkHost.connect(Box::new(peer)).await.unwrap();
    sleep_until(start + Duration::from_secs(30)).await;
    let [payload] = take_pings(&mut receive).try_into().expect("one host ping");
    blocked.store(true, Ordering::Relaxed);
    host.link.close(HostClose::Ended("finished".into()));
    idle_barrier().await;
    send.send(Message::Pong(payload)).unwrap();

    sleep_until(start + Duration::from_millis(59_999)).await;
    assert_eq!(poll!(&mut host.ended), Poll::Pending);
    sleep_until(start + Duration::from_millis(60_001)).await;
    assert_eq!(poll!(&mut host.ended), Poll::Ready(timed_out(4403)));
}

#[tokio::test(start_paused = true)]
async fn machine_close_bounds_status_drain_even_when_host_keeps_sending_frames() {
    let start = Instant::now();
    let (handler, _) = Handler::echo();
    let (machine_io, host_io) = duplex(8 * 1024);
    let blocked = Arc::new(AtomicBool::new(false));
    let machine_socket = BlockWrites {
        socket: socket::client(machine_io),
        blocked: blocked.clone(),
    };
    let mut pair =
        pair_with_sockets(handler, Box::new(machine_socket), socket::server(host_io)).await;
    let _unread = pair.host.link.open_status().await.unwrap();
    publish_branch_lines(&pair.status, 4_112).await;

    // The host's first ping reaches the machine at 25 seconds. Its later
    // pings must leave that frame deadline fixed after the close request.
    sleep_until(start + Duration::from_secs(26)).await;
    blocked.store(true, Ordering::Relaxed);
    pair.status.goodbye();
    pair.closer.close();

    sleep_until(start + Duration::from_millis(84_999)).await;
    assert!(poll!(&mut pair.machine).is_pending());
    sleep_until(start + Duration::from_millis(85_001)).await;
    let result = poll!(&mut pair.machine);
    assert!(
        matches!(result, Poll::Ready(Ok(ref end)) if end == &timed_out(1000)),
        "{result:?}"
    );
}

fn timed_out(code: u16) -> LinkEnd {
    LinkEnd::Lost(Lost::CloseTimeout {
        code: CloseCode(code),
    })
}

fn blocked_peer() -> (mpsc::UnboundedSender<Message>, BlockedPeer) {
    let (tx, rx) = mpsc::unbounded_channel();
    (tx, BlockedPeer(rx))
}

struct BlockedPeer(mpsc::UnboundedReceiver<Message>);

impl Stream for BlockedPeer {
    type Item = Result<Message, SocketError>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        self.0.poll_recv(cx).map(|message| message.map(Ok))
    }
}

impl Sink<Message> for BlockedPeer {
    type Error = SocketError;

    fn poll_ready(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        Poll::Pending
    }

    fn start_send(self: Pin<&mut Self>, _: Message) -> Result<(), SocketError> {
        panic!("a blocked sink cannot accept a message")
    }

    fn poll_flush(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        Poll::Pending
    }

    fn poll_close(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        Poll::Pending
    }
}

struct BlockWrites {
    socket: Box<dyn Socket>,
    blocked: Arc<AtomicBool>,
}

impl Stream for BlockWrites {
    type Item = Result<Message, SocketError>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        Pin::new(&mut self.socket).poll_next(cx)
    }
}

impl Sink<Message> for BlockWrites {
    type Error = SocketError;

    fn poll_ready(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        if self.blocked.load(Ordering::Relaxed) {
            Poll::Pending
        } else {
            Pin::new(&mut self.socket).poll_ready(cx)
        }
    }

    fn start_send(mut self: Pin<&mut Self>, message: Message) -> Result<(), SocketError> {
        Pin::new(&mut self.socket).start_send(message)
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        if self.blocked.load(Ordering::Relaxed) {
            Poll::Pending
        } else {
            Pin::new(&mut self.socket).poll_flush(cx)
        }
    }

    fn poll_close(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        Pin::new(&mut self.socket).poll_close(cx)
    }
}
