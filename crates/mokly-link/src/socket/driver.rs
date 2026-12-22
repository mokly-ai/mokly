//! Pump both directions of the WebSocket and apply the role's socket timers.

use std::io::ErrorKind;

use futures_util::stream::{SplitSink, SplitStream};
use futures_util::{FutureExt, SinkExt, StreamExt, future::BoxFuture};
use tokio::io::{AsyncWriteExt, DuplexStream};
use tokio::sync::{Notify, mpsc};
use tokio::task::consume_budget;
use tokio::time::{Instant, MissedTickBehavior, interval_at, sleep_until, timeout_at};

use tokio_util::sync::CancellationToken;

use crate::limits::{MESSAGE_BYTES, PING_INTERVAL};

use super::heartbeat::HostPings;
use super::lifecycle::{CloseRequest, Lifecycle};
use super::pipe::{ByteStream, WriteBlocked, pipeline};
use super::{Close, CloseCode, LinkEnd, Lost, Message, Socket, SocketError};

#[derive(Clone, Copy)]
pub(crate) enum Role {
    Machine,
    Host,
}

enum Stop {
    Close(CloseRequest),
    End(LinkEnd),
}

impl Stop {
    fn close(code: CloseCode, deadline: Instant) -> Self {
        Self::Close(CloseRequest::immediate(code, deadline))
    }
}

pub(crate) fn transport(
    socket: Box<dyn Socket>,
    role: Role,
    lifecycle: Lifecycle,
    drained: Option<CancellationToken>,
) -> (ByteStream, BoxFuture<'static, LinkEnd>, WriteBlocked) {
    let (io, socket_io, blocked) = pipeline();
    let driver = async move {
        drive(
            socket,
            role,
            lifecycle,
            drained,
            socket_io.input,
            socket_io.output,
        )
        .await
    };
    (io, Box::pin(driver), blocked)
}

async fn drive(
    socket: Box<dyn Socket>,
    role: Role,
    lifecycle: Lifecycle,
    drained: Option<CancellationToken>,
    mut input: DuplexStream,
    mut output: mpsc::Receiver<bytes::Bytes>,
) -> LinkEnd {
    let (mut sink, mut stream) = socket.split();
    let pings = match role {
        Role::Machine => None,
        Role::Host => match HostPings::new() {
            Ok(pings) => Some(pings),
            Err(_) => {
                return LinkEnd::Lost(Lost::Io {
                    kind: ErrorKind::Other,
                });
            }
        },
    };
    lifecycle.start();
    let pong_pending = Notify::new();
    let pong_flushed = Notify::new();
    let stop = tokio::select! {
        biased;
        stop = control(role, &lifecycle, drained) => stop,
        stop = receive(&mut stream, &mut input, &lifecycle, pings.as_ref(), &pong_pending, &pong_flushed) => stop,
        result = send(&mut sink, &mut output, pings.as_ref(), &pong_pending, &pong_flushed) => {
            Stop::End(result)
        }
    };

    match stop {
        Stop::Close(request) => {
            let deadline = request.deadline;
            let end = finish(&mut sink, &mut stream, &mut output, request).await;
            if matches!((role, &end), (Role::Host, LinkEnd::Closed(_))) {
                let _ = timeout_at(deadline, receive_during_close(&mut stream)).await;
            }
            end
        }
        Stop::End(end) => {
            if !matches!(end, LinkEnd::Lost(Lost::CloseTimeout { .. })) {
                let _ = sink.flush().now_or_never();
            }
            end
        }
    }
}

async fn send(
    sink: &mut SplitSink<Box<dyn Socket>, Message>,
    output: &mut mpsc::Receiver<bytes::Bytes>,
    host_pings: Option<&HostPings>,
    pong_pending: &Notify,
    pong_flushed: &Notify,
) -> LinkEnd {
    let mut pings = interval_at(Instant::now() + PING_INTERVAL, PING_INTERVAL);
    pings.set_missed_tick_behavior(MissedTickBehavior::Skip);
    loop {
        let result = tokio::select! {
            _ = pings.tick(), if host_pings.is_some() => {
                let Some(payload) = host_pings.and_then(HostPings::ping) else {
                    return LinkEnd::Lost(Lost::Ended);
                };
                sink.send(Message::Ping(payload)).await
            }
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
    lifecycle: &Lifecycle,
    host_pings: Option<&HostPings>,
    pong_pending: &Notify,
    pong_flushed: &Notify,
) -> Stop {
    while let Some(message) = stream.next().await {
        consume_budget().await;
        if host_pings.is_none() && message.is_ok() {
            lifecycle.record_activity();
        }
        match message {
            Ok(Message::Binary(bytes)) => {
                if bytes.len() > MESSAGE_BYTES {
                    return Stop::close(CloseCode::TOO_LARGE, lifecycle.deadline());
                }
                if input.write_all(&bytes).await.is_err() {
                    return Stop::End(LinkEnd::Lost(Lost::Http2));
                }
            }
            Ok(Message::Text) => {
                return Stop::close(CloseCode::UNSUPPORTED_DATA, lifecycle.deadline());
            }
            Ok(Message::Ping(bytes) | Message::Pong(bytes)) if bytes.len() > MESSAGE_BYTES => {
                return Stop::close(CloseCode::TOO_LARGE, lifecycle.deadline());
            }
            Ok(Message::Ping(_)) => {
                pong_pending.notify_one();
                pong_flushed.notified().await;
            }
            Ok(Message::Pong(bytes)) => {
                if host_pings.is_some_and(|pings| pings.acknowledge(&bytes)) {
                    lifecycle.record_activity();
                }
            }
            Ok(Message::Close(close)) => return Stop::End(peer_close(close)),
            Err(SocketError::TooLarge) => {
                return Stop::close(CloseCode::TOO_LARGE, lifecycle.deadline());
            }
            Err(error) => return Stop::End(from_socket_error(error)),
        }
    }
    Stop::End(LinkEnd::Lost(Lost::Ended))
}

async fn control(role: Role, lifecycle: &Lifecycle, drained: Option<CancellationToken>) -> Stop {
    let mut changes = lifecycle.subscribe();
    loop {
        let (deadline, closing) = {
            let state = changes.borrow_and_update();
            (state.deadline, state.closing.clone())
        };
        if let Some(request) = closing {
            if let Some(drained) = drained.filter(|_| request.drain_writes) {
                tokio::select! {
                    biased;
                    _ = drained.cancelled() => {}
                    _ = sleep_until(request.deadline) => return Stop::End(request.timed_out()),
                }
            }
            return Stop::Close(request);
        }

        let deadline = deadline.unwrap_or_else(|| lifecycle.deadline());
        tokio::select! {
            biased;
            Ok(()) = changes.changed() => {}
            _ = sleep_until(deadline) => return match role {
                Role::Machine => Stop::End(LinkEnd::Lost(Lost::Idle)),
                Role::Host => Stop::close(CloseCode::PONG_TIMEOUT, deadline),
            },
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
            Err(_) if Instant::now() >= request.deadline => request.timed_out(),
            Err(error) => from_socket_error(error),
        },
        _ = sleep_until(request.deadline) => request.timed_out(),
        end = receive_during_close(stream) => end,
    }
}

async fn receive_during_close(stream: &mut SplitStream<Box<dyn Socket>>) -> LinkEnd {
    while let Some(message) = stream.next().await {
        consume_budget().await;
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
