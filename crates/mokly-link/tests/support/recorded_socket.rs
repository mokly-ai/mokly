//! An in-process socket that records the outgoing wire messages.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::pin::Pin;
use std::task::{Context, Poll};

use bytes::Bytes;
use futures_util::{Sink, Stream};
use mokly_link::socket::{Message, Socket, SocketError};
use tokio::sync::mpsc;

struct RecordedSocket {
    inbound: mpsc::UnboundedReceiver<Message>,
    outbound: mpsc::UnboundedSender<Message>,
}

pub(crate) fn socket_fixture() -> (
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

pub(crate) fn take_pings(receive: &mut mpsc::UnboundedReceiver<Message>) -> Vec<Bytes> {
    std::iter::from_fn(|| receive.try_recv().ok())
        .filter_map(|message| match message {
            Message::Ping(payload) => Some(payload),
            _ => None,
        })
        .collect()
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
