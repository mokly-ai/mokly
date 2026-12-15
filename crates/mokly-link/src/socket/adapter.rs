//! Adapt an upgraded IO stream using tokio-websockets.

use std::pin::Pin;
use std::task::{Context, Poll};

use futures_util::{Sink, Stream};
use tokio::io::{AsyncRead, AsyncWrite};
use tokio_websockets::{ClientBuilder, Config, Limits, ServerBuilder, WebSocketStream};

use crate::limits::MESSAGE_BYTES;

use super::{Close, CloseCode, Message, Socket, SocketError};

/// Wrap an upgraded client stream, including any bytes read during upgrade.
pub fn client(stream: impl AsyncRead + AsyncWrite + Send + Unpin + 'static) -> Box<dyn Socket> {
    Box::new(Adapter {
        stream: ClientBuilder::new()
            .config(config())
            .limits(limits())
            .take_over(stream),
        oversized: false,
    })
}

/// Wrap an upgraded server stream with the link's WebSocket message limit.
pub fn server(stream: impl AsyncRead + AsyncWrite + Send + Unpin + 'static) -> Box<dyn Socket> {
    Box::new(Adapter {
        stream: ServerBuilder::new()
            .config(config())
            .limits(limits())
            .serve(stream),
        oversized: false,
    })
}

fn config() -> Config {
    Config::default().frame_size(MESSAGE_BYTES)
}

fn limits() -> Limits {
    Limits::default().max_payload_len(Some(MESSAGE_BYTES))
}

struct Adapter<T> {
    stream: WebSocketStream<T>,
    oversized: bool,
}

impl<T: AsyncRead + AsyncWrite + Unpin> Stream for Adapter<T> {
    type Item = Result<Message, SocketError>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        match Pin::new(&mut self.stream).poll_next(cx) {
            Poll::Ready(Some(Ok(message))) => Poll::Ready(Some(Ok(from_websocket(message)))),
            Poll::Ready(Some(Err(error))) => {
                let error = socket_error(error);
                self.oversized = error == SocketError::TooLarge;
                Poll::Ready(Some(Err(error)))
            }
            Poll::Ready(None) => Poll::Ready(None),
            Poll::Pending => Poll::Pending,
        }
    }
}

impl<T: AsyncRead + AsyncWrite + Unpin> Sink<Message> for Adapter<T> {
    type Error = SocketError;

    fn poll_ready(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        sink_poll(Pin::new(&mut self.stream).poll_ready(cx))
    }

    fn start_send(mut self: Pin<&mut Self>, message: Message) -> Result<(), SocketError> {
        let fallback = self.oversized
            && matches!(&message, Message::Close(Some(close)) if close.code == CloseCode::TOO_LARGE);
        let message = to_websocket(message)?;
        match Pin::new(&mut self.stream).start_send(message) {
            Ok(()) => Ok(()),
            Err(tokio_websockets::Error::AlreadyClosed) if fallback => Ok(()),
            Err(error) => Err(socket_error(error)),
        }
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        sink_poll(Pin::new(&mut self.stream).poll_flush(cx))
    }

    fn poll_close(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Result<(), SocketError>> {
        sink_poll(Pin::new(&mut self.stream).poll_close(cx))
    }
}

fn socket_error(error: tokio_websockets::Error) -> SocketError {
    match error {
        tokio_websockets::Error::PayloadTooLong { .. } => SocketError::TooLarge,
        tokio_websockets::Error::Io(error) => SocketError::Io { kind: error.kind() },
        _ => SocketError::Protocol,
    }
}

fn sink_poll(result: Poll<Result<(), tokio_websockets::Error>>) -> Poll<Result<(), SocketError>> {
    match result {
        Poll::Ready(Err(error)) => Poll::Ready(Err(socket_error(error))),
        Poll::Ready(Ok(())) => Poll::Ready(Ok(())),
        Poll::Pending => Poll::Pending,
    }
}

fn from_websocket(message: tokio_websockets::Message) -> Message {
    if let Some((code, reason)) = message.as_close() {
        let close = (code != tokio_websockets::CloseCode::NO_STATUS_RECEIVED).then(|| Close {
            code: CloseCode(code.into()),
            reason: reason.to_owned(),
        });
        return Message::Close(close);
    }
    if message.is_binary() {
        Message::Binary(message.into_payload().into())
    } else if message.is_ping() {
        Message::Ping(message.into_payload().into())
    } else if message.is_pong() {
        Message::Pong(message.into_payload().into())
    } else {
        Message::Text
    }
}

fn to_websocket(message: Message) -> Result<tokio_websockets::Message, SocketError> {
    Ok(match message {
        Message::Binary(bytes) => tokio_websockets::Message::binary(bytes),
        Message::Text => tokio_websockets::Message::text(String::new()),
        Message::Ping(bytes) => tokio_websockets::Message::ping(bytes),
        Message::Pong(bytes) => tokio_websockets::Message::pong(bytes),
        Message::Close(None) => tokio_websockets::Message::close(None, ""),
        Message::Close(Some(close)) => {
            let Ok(code) = tokio_websockets::CloseCode::try_from(close.code.0) else {
                return Err(SocketError::Protocol);
            };
            if code.is_reserved() {
                return Err(SocketError::Protocol);
            }
            tokio_websockets::Message::close(Some(code), &close.reason)
        }
    })
}
