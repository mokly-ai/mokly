//! The messages of a DevTools pipe: JSON text that ends with a NUL byte.

use std::io;

use thiserror::Error;
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncWrite, AsyncWriteExt, BufReader};

/// The largest message that the server reads from the browser: 64 MiB.
pub(super) const MAX_MESSAGE: usize = 64 * 1024 * 1024;

/// Why the pipe gave no next message.
#[derive(Debug, Error)]
pub(super) enum FrameError {
    /// The pipe failed.
    #[error("[mokly-mcp/browser] the browser pipe failed")]
    Read {
        /// The read error.
        source: io::Error,
    },
    /// The pipe ended inside a message.
    #[error("[mokly-mcp/browser] the browser pipe ended inside a message")]
    Truncated,
    /// A message passed the limit.
    #[error("[mokly-mcp/browser] a browser message passed its limit")]
    TooLarge,
}

/// Reads the messages that the browser writes.
pub(super) struct FrameReader {
    input: BufReader<Box<dyn AsyncRead + Send + Unpin>>,
    limit: usize,
}

impl FrameReader {
    /// Read `input` with a limit for each message.
    pub(super) fn new(input: Box<dyn AsyncRead + Send + Unpin>, limit: usize) -> Self {
        Self {
            input: BufReader::new(input),
            limit,
        }
    }

    /// Read the next message, without its NUL byte, into `message`. Give false
    /// when the pipe ends between two messages.
    pub(super) async fn next(&mut self, message: &mut Vec<u8>) -> Result<bool, FrameError> {
        message.clear();
        loop {
            let available = match self.input.fill_buf().await {
                Ok(available) => available,
                Err(source) => return Err(FrameError::Read { source }),
            };
            if available.is_empty() {
                return if message.is_empty() {
                    Ok(false)
                } else {
                    Err(FrameError::Truncated)
                };
            }
            let end = available.iter().position(|byte| *byte == 0);
            let take = end.unwrap_or(available.len());
            if message.len() + take > self.limit {
                return Err(FrameError::TooLarge);
            }
            message.extend_from_slice(&available[..take]);
            self.input.consume(take + usize::from(end.is_some()));
            if end.is_some() {
                return Ok(true);
            }
        }
    }
}

/// Write one message and its NUL byte.
pub(super) async fn write_frame(
    output: &mut (dyn AsyncWrite + Send + Unpin),
    message: &[u8],
) -> io::Result<()> {
    output.write_all(message).await?;
    output.write_all(&[0]).await?;
    output.flush().await
}
