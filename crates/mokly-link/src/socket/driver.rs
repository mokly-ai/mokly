//! Pump both directions of the WebSocket and apply the role's socket timers.

use futures_util::stream::{SplitSink, SplitStream};
use futures_util::{FutureExt, SinkExt, StreamExt, future::BoxFuture};
use tokio::io::{AsyncWriteExt, DuplexStream};
use tokio::sync::{Notify, mpsc, watch};
use tokio::time::{Instant, MissedTickBehavior, interval_at, sleep_until};

use crate::limits::{FRAME_TIMEOUT, MESSAGE_BYTES, PING_INTERVAL, PONG_TIMEOUT};

use super::pipe::{ByteStream, WriteBlocked, pipeline};
use super::{Close, CloseCode, LinkEnd, Lost, Message, Socket, SocketError};

#[derive(Clone, Copy)]
pub(crate) enum Role {
    Machine,
    Host,
}

#[derive(Clone)]
pub(crate) struct CloseRequest {
    pub(crate) close: Close,
    pub(crate) drain_writes: bool,
}

enum Stop {
    Close(CloseRequest),
    End(LinkEnd),
}

impl Stop {
    fn close(code: CloseCode) -> Self {
        Self::Close(CloseRequest {
            close: Close {
                code,
                reason: String::new(),
            },
            drain_writes: false,
        })
    }
}

pub(crate) fn transport(
    socket: Box<dyn Socket>,
    role: Role,
    close: watch::Receiver<Option<CloseRequest>>,
) -> (ByteStream, BoxFuture<'static, LinkEnd>, WriteBlocked) {
    let (io, socket_io, blocked) = pipeline();
    let driver = async move { drive(socket, role, close, socket_io.input, socket_io.output).await };
    (io, Box::pin(driver), blocked)
}

async fn drive(
    socket: Box<dyn Socket>,
    role: Role,
    mut close: watch::Receiver<Option<CloseRequest>>,
    mut input: DuplexStream,
    mut output: mpsc::Receiver<bytes::Bytes>,
) -> LinkEnd {
    let (mut sink, mut stream) = socket.split();
    let (seen, last_seen) = watch::channel(Instant::now());
    let pong_pending = Notify::new();
    let pong_flushed = Notify::new();
    let stop = tokio::select! {
        biased;
        stop = receive(&mut stream, &mut input, role, &seen, &pong_pending, &pong_flushed) => stop,
        request = close.wait_for(Option::is_some) => {
            match request.ok().and_then(|request| request.clone()) {
                Some(request) => Stop::Close(request),
                None => Stop::End(LinkEnd::Lost(Lost::Ended)),
            }
        }
        stop = idle(role, last_seen) => stop,
        result = send(&mut sink, &mut output, role, &pong_pending, &pong_flushed) => {
            Stop::End(result)
        }
    };

    match stop {
        Stop::Close(request) => finish(&mut sink, &mut stream, &mut output, request).await,
        Stop::End(end) => {
            let _ = sink.flush().now_or_never();
            end
        }
    }
}

async fn send(
    sink: &mut SplitSink<Box<dyn Socket>, Message>,
    output: &mut mpsc::Receiver<bytes::Bytes>,
    role: Role,
    pong_pending: &Notify,
    pong_flushed: &Notify,
) -> LinkEnd {
    let mut pings = interval_at(Instant::now() + PING_INTERVAL, PING_INTERVAL);
    pings.set_missed_tick_behavior(MissedTickBehavior::Skip);
    loop {
        let result = tokio::select! {
            _ = pings.tick(), if matches!(role, Role::Host) => sink.send(Message::Ping(Default::default())).await,
            _ = pong_pending.notified() => {
                let result = sink.flush().await;
                pong_flushed.notify_one();
                result
            }
            Some(bytes) = output.recv() => sink.send(Message::Binary(bytes)).await,
        };
        if let Err(error) = result {
            return from_socket_error(error);
        }
    }
}

async fn receive(
    stream: &mut SplitStream<Box<dyn Socket>>,
    input: &mut DuplexStream,
    role: Role,
    seen: &watch::Sender<Instant>,
    pong_pending: &Notify,
    pong_flushed: &Notify,
) -> Stop {
    while let Some(message) = stream.next().await {
        if matches!(role, Role::Machine) || matches!(message, Ok(Message::Pong(_))) {
            seen.send_replace(Instant::now());
        }
        match message {
            Ok(Message::Binary(bytes)) => {
                if bytes.len() > MESSAGE_BYTES {
                    return Stop::close(CloseCode::TOO_LARGE);
                }
                if input.write_all(&bytes).await.is_err() {
                    return Stop::End(LinkEnd::Lost(Lost::Http2));
                }
            }
            Ok(Message::Text) => return Stop::close(CloseCode::UNSUPPORTED_DATA),
            Ok(Message::Ping(bytes) | Message::Pong(bytes)) if bytes.len() > MESSAGE_BYTES => {
                return Stop::close(CloseCode::TOO_LARGE);
            }
            Ok(Message::Ping(_)) => {
                pong_pending.notify_one();
                pong_flushed.notified().await;
            }
            Ok(Message::Pong(_)) => {}
            Ok(Message::Close(close)) => return Stop::End(peer_close(close)),
            Err(SocketError::TooLarge) => return Stop::close(CloseCode::TOO_LARGE),
            Err(error) => return Stop::End(from_socket_error(error)),
        }
    }
    Stop::End(LinkEnd::Lost(Lost::Ended))
}

async fn idle(role: Role, mut seen: watch::Receiver<Instant>) -> Stop {
    let (timeout, stop) = match role {
        Role::Machine => (FRAME_TIMEOUT, Stop::End(LinkEnd::Lost(Lost::Idle))),
        Role::Host => (PONG_TIMEOUT, Stop::close(CloseCode::PONG_TIMEOUT)),
    };
    loop {
        let deadline = *seen.borrow_and_update() + timeout;
        tokio::select! {
            biased;
            Ok(()) = seen.changed() => {}
            _ = sleep_until(deadline) => return stop,
        }
    }
}

async fn finish(
    sink: &mut SplitSink<Box<dyn Socket>, Message>,
    stream: &mut SplitStream<Box<dyn Socket>>,
    output: &mut mpsc::Receiver<bytes::Bytes>,
    request: CloseRequest,
) -> LinkEnd {
    let send_close = async {
        if request.drain_writes {
            while let Ok(bytes) = output.try_recv() {
                sink.send(Message::Binary(bytes)).await?;
            }
        }
        sink.send(Message::Close(Some(request.close.clone())))
            .await?;
        Ok(())
    };
    tokio::select! {
        biased;
        result = send_close => match result {
            Ok(()) => LinkEnd::Closed(request.close),
            Err(error) => from_socket_error(error),
        },
        end = receive_during_close(stream) => end,
    }
}

async fn receive_during_close(stream: &mut SplitStream<Box<dyn Socket>>) -> LinkEnd {
    while let Some(message) = stream.next().await {
        match message {
            Ok(Message::Close(close)) => return peer_close(close),
            // The receive error that requested a 1009 may be followed by an
            // EOF when the adapter flushes the automatic close.
            Err(SocketError::TooLarge) => {}
            Err(error) => return from_socket_error(error),
            Ok(_) => {}
        }
    }
    LinkEnd::Lost(Lost::Ended)
}

fn peer_close(close: Option<Close>) -> LinkEnd {
    match close {
        Some(close) => LinkEnd::PeerClosed(close),
        None => LinkEnd::Lost(Lost::Ended),
    }
}

fn from_socket_error(error: SocketError) -> LinkEnd {
    LinkEnd::Lost(match error {
        SocketError::Io { kind } => Lost::Io { kind },
        _ => Lost::Ended,
    })
}
