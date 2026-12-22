//! WebSocket transport boundary and link termination.

use std::io::ErrorKind;

use bytes::Bytes;
use futures_util::{Sink, Stream};
use thiserror::Error;

mod adapter;
pub(crate) mod driver;
mod heartbeat;
pub(crate) mod lifecycle;
pub(crate) mod pipe;

pub use adapter::{client, server};

/// A WebSocket message at the link boundary.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Message {
    /// Bytes from the HTTP/2 connection.
    Binary(Bytes),
    /// A text message, which the link refuses.
    Text,
    /// A ping and its payload.
    Ping(Bytes),
    /// A pong and its payload.
    Pong(Bytes),
    /// A close frame with an optional code and reason.
    Close(Option<Close>),
}

/// The code and reason of a close frame.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Close {
    /// The WebSocket close code.
    pub code: CloseCode,
    /// The close reason before terminal escaping.
    pub reason: String,
}

/// A numeric WebSocket close code.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct CloseCode(pub u16);

impl CloseCode {
    /// The machine ended normally.
    pub const NORMAL: Self = Self(1000);
    /// The host is shutting down.
    pub const GOING_AWAY: Self = Self(1001);
    /// A side received a text message.
    pub const UNSUPPORTED_DATA: Self = Self(1003);
    /// A side received a message above the limit.
    pub const TOO_LARGE: Self = Self(1009);
    /// The host ended the link.
    pub const ENDED: Self = Self(4403);
    /// The host did not receive a pong.
    pub const PONG_TIMEOUT: Self = Self(4408);
    /// A newer exchange replaced the link.
    pub const REPLACED: Self = Self(4409);
}

/// A WebSocket transport failure.
#[derive(Clone, Copy, Debug, Eq, Error, PartialEq)]
pub enum SocketError {
    /// The incoming message exceeded the maximum payload length.
    #[error("[mokly-link/socket] message exceeds the payload limit")]
    TooLarge,
    /// The underlying transport failed.
    #[error("[mokly-link/socket] transport failed: {kind}")]
    Io {
        /// The transport error kind.
        kind: ErrorKind,
    },
    /// The peer or message broke the WebSocket protocol.
    #[error("[mokly-link/socket] WebSocket protocol failure")]
    Protocol,
}

/// A WebSocket that queues pong replies when its stream yields pings.
///
/// A host socket yields each pong with its payload.
///
/// Expose oversized messages as `SocketError::TooLarge` when the transport
/// cannot yield them with their length. For a text payload above the limit,
/// return the error before discarding the payload. The link then sends close 1009.
/// A transport that already queued that close must allow the link to flush it.
pub trait Socket:
    Stream<Item = Result<Message, SocketError>> + Sink<Message, Error = SocketError> + Send + Unpin
{
}

impl<T> Socket for T where
    T: Stream<Item = Result<Message, SocketError>>
        + Sink<Message, Error = SocketError>
        + Send
        + Unpin
{
}

/// How a running link ended.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum LinkEnd {
    /// The peer sent a close with a code.
    PeerClosed(Close),
    /// This side sent and flushed a close. The host also waited for the reply,
    /// the end of the stream, or the heartbeat deadline.
    Closed(Close),
    /// The link ended without a close code.
    Lost(Lost),
}

/// Why a link ended without a close code.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Lost {
    /// The transport ended without a close code.
    Ended,
    /// The underlying transport failed.
    Io {
        /// The transport error kind.
        kind: ErrorKind,
    },
    /// The machine received no messages from the host within the idle period.
    Idle,
    /// The heartbeat deadline expired before this side could flush its close.
    CloseTimeout {
        /// The code this side intended to send.
        code: CloseCode,
    },
    /// The HTTP/2 connection ended before a WebSocket close.
    Http2,
}
