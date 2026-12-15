//! Decode status lines across arbitrary HTTP body chunks.

use std::future::poll_fn;
use std::pin::Pin;
use std::task::{Context, Poll, ready};

use bytes::{Buf, Bytes};
use futures_util::Stream;
use http_body_util::{BodyDataStream, BodyExt};

use crate::channel::LinkBody;
use crate::limits::STATUS_LINE_BYTES;
use crate::wire::status::{StatusLine, UnusableLine};

/// The status lines from a machine on one status channel.
///
/// As a stream, it gives the usable lines and skips each unusable line.
/// [`StatusLines::read`] also gives the reason for each unusable line. The
/// reader writes no log, so its caller decides how to report unusable lines.
pub struct StatusLines {
    chunks: BodyDataStream<LinkBody>,
    chunk: Bytes,
    line: Vec<u8>,
    discarding: bool,
}

impl StatusLines {
    /// Read status lines from a streaming response body.
    pub fn new(body: LinkBody) -> Self {
        Self {
            chunks: body.into_data_stream(),
            chunk: Bytes::new(),
            line: Vec::with_capacity(STATUS_LINE_BYTES),
            discarding: false,
        }
    }

    /// Read the next usable line, or the reason why the next line is unusable.
    /// A line of an unknown type passes in silence, because a newer machine can
    /// send it. `None` means that the channel ended.
    pub async fn read(&mut self) -> Option<Result<StatusLine, UnusableLine>> {
        poll_fn(|cx| self.poll_read(cx)).await
    }

    fn poll_read(
        &mut self,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<StatusLine, UnusableLine>>> {
        loop {
            if self.chunk.is_empty() {
                match ready!(Pin::new(&mut self.chunks).poll_next(cx)) {
                    Some(Ok(chunk)) => self.chunk = chunk,
                    Some(Err(_)) => {
                        tracing::debug!("status body ended with an error");
                        return Poll::Ready(None);
                    }
                    None => return Poll::Ready(None),
                }
            }

            let newline = self.chunk.iter().position(|byte| *byte == b'\n');
            let count = newline.unwrap_or(self.chunk.len());
            if self.discarding {
                self.skip(count, newline.is_some());
                continue;
            }
            if self.line.len() + count >= STATUS_LINE_BYTES {
                self.line.clear();
                self.skip(count, newline.is_some());
                return Poll::Ready(Some(Err(UnusableLine::TooLarge)));
            }
            let bytes = self.chunk.split_to(count);
            self.line.extend_from_slice(&bytes);
            if newline.is_some() {
                self.chunk.advance(1);
                let decoded = StatusLine::decode(&self.line);
                self.line.clear();
                if let Some(read) = decoded.transpose() {
                    return Poll::Ready(Some(read));
                }
            }
        }
    }

    /// Drop the bytes of an unusable line up to its LF, and the LF when it came.
    fn skip(&mut self, count: usize, ended: bool) {
        self.chunk.advance(count + usize::from(ended));
        self.discarding = !ended;
    }
}

impl Stream for StatusLines {
    type Item = StatusLine;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<StatusLine>> {
        loop {
            match ready!(self.poll_read(cx)) {
                Some(Ok(line)) => return Poll::Ready(Some(line)),
                Some(Err(_)) => {}
                None => return Poll::Ready(None),
            }
        }
    }
}
