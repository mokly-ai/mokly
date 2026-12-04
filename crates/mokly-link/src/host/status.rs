//! Decode status lines across arbitrary HTTP body chunks.

use std::pin::Pin;
use std::task::{Context, Poll, ready};

use bytes::{Buf, Bytes};
use futures_util::Stream;
use http_body_util::{BodyDataStream, BodyExt};

use crate::channel::LinkBody;
use crate::limits::STATUS_LINE_BYTES;
use crate::wire::status::StatusLine;

/// A stream of recognized status lines from a machine.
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
}

impl Stream for StatusLines {
    type Item = StatusLine;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<StatusLine>> {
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
            if !self.discarding {
                if self.line.len() + count >= STATUS_LINE_BYTES {
                    tracing::warn!("status line exceeds the byte limit");
                    self.line.clear();
                    self.discarding = true;
                } else {
                    let bytes = self.chunk.split_to(count);
                    self.line.extend_from_slice(&bytes);
                    if newline.is_some() {
                        self.chunk.advance(1);
                        let parsed = StatusLine::decode(&self.line);
                        self.line.clear();
                        if parsed.is_some() {
                            return Poll::Ready(parsed);
                        }
                    }
                    continue;
                }
            }
            self.chunk.advance(count + usize::from(newline.is_some()));
            self.discarding = newline.is_none();
        }
    }
}
