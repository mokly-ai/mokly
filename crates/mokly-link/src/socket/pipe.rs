//! Bounded and independent byte queues between HTTP/2 and the socket driver.

use std::io;
use std::pin::Pin;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::task::{Context, Poll};

use bytes::Bytes;
use tokio::io::{AsyncRead, AsyncWrite, DuplexStream, ReadBuf, duplex};
use tokio::sync::mpsc;
use tokio_util::sync::PollSender;

use crate::limits::{CONNECTION_WINDOW, MESSAGE_BYTES};

/// Leave room to receive a full connection window and its framing even when
/// the local HTTP/2 codec waits for a blocked write before it reads again.
const READ_AHEAD: usize = CONNECTION_WINDOW as usize + MESSAGE_BYTES;
const WRITE_QUEUE: usize = 4;

pub(crate) struct ByteStream {
    input: DuplexStream,
    output: PollSender<Bytes>,
    blocked: WriteBlocked,
}

pub(super) struct SocketIo {
    pub(super) input: DuplexStream,
    pub(super) output: mpsc::Receiver<Bytes>,
}

#[derive(Clone, Default)]
pub(crate) struct WriteBlocked(Arc<AtomicBool>);

impl WriteBlocked {
    pub(crate) fn clear(&self) {
        self.0.store(false, Ordering::Relaxed);
    }

    pub(crate) fn get(&self) -> bool {
        self.0.load(Ordering::Relaxed)
    }
}

pub(super) fn pipeline() -> (ByteStream, SocketIo, WriteBlocked) {
    let (input, socket_input) = duplex(READ_AHEAD);
    let (output, socket_output) = mpsc::channel(WRITE_QUEUE);
    let blocked = WriteBlocked::default();
    (
        ByteStream {
            input,
            output: PollSender::new(output),
            blocked: blocked.clone(),
        },
        SocketIo {
            input: socket_input,
            output: socket_output,
        },
        blocked,
    )
}

impl AsyncRead for ByteStream {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        Pin::new(&mut self.input).poll_read(cx, buf)
    }
}

impl AsyncWrite for ByteStream {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &[u8],
    ) -> Poll<io::Result<usize>> {
        let size = buf.len().min(MESSAGE_BYTES);
        if size == 0 {
            return Poll::Ready(Ok(0));
        }
        match self.output.poll_reserve(cx) {
            Poll::Pending => {
                self.blocked.0.store(true, Ordering::Relaxed);
                Poll::Pending
            }
            Poll::Ready(Ok(())) => {
                let _ = self.output.send_item(Bytes::copy_from_slice(&buf[..size]));
                Poll::Ready(Ok(size))
            }
            // EOF on the read side lets HTTP/2 receive any final frames. A
            // write error here could cut the read short before those arrive.
            Poll::Ready(Err(_)) => Poll::Ready(Ok(size)),
        }
    }

    fn poll_flush(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<io::Result<()>> {
        Poll::Ready(Ok(()))
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<io::Result<()>> {
        self.output.close();
        Poll::Ready(Ok(()))
    }
}
