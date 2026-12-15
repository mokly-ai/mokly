//! The lines of standard input, each with a limit of 1 MiB.

use std::io;
use std::mem;

use tokio::io::{AsyncBufRead, AsyncBufReadExt};

/// The longest line that the server reads, without its LF: 1 MiB.
const MAX_LINE: usize = 1024 * 1024;

/// One read of standard input.
#[derive(Debug, PartialEq, Eq)]
pub(super) enum Line {
    /// The bytes of a line without its LF.
    Message(Vec<u8>),
    /// A line longer than the limit. The reader skipped it.
    TooLarge,
    /// Standard input ended. Bytes after the last LF are no message.
    End,
}

/// Reads the lines of an input. A read that stops in the middle of a line
/// keeps the bytes that it took, so the next read goes on with them.
pub(super) struct Lines<'a> {
    input: &'a mut (dyn AsyncBufRead + Send + Unpin),
    line: Vec<u8>,
    too_large: bool,
}

impl<'a> Lines<'a> {
    /// Read the lines of `input`.
    pub(super) fn new(input: &'a mut (dyn AsyncBufRead + Send + Unpin)) -> Self {
        Self {
            input,
            line: Vec::new(),
            too_large: false,
        }
    }

    /// Read the next line. The only wait is for more input, so a drop of this
    /// future loses no byte.
    pub(super) async fn next(&mut self) -> io::Result<Line> {
        loop {
            let available = self.input.fill_buf().await?;
            if available.is_empty() {
                self.line.clear();
                self.too_large = false;
                return Ok(Line::End);
            }
            let newline = available.iter().position(|byte| *byte == b'\n');
            let take = newline.unwrap_or(available.len());
            if !self.too_large {
                if self.line.len() + take > MAX_LINE {
                    self.too_large = true;
                    self.line.clear();
                } else {
                    self.line.extend_from_slice(&available[..take]);
                }
            }
            self.input.consume(take + usize::from(newline.is_some()));
            if newline.is_some() {
                if mem::take(&mut self.too_large) {
                    return Ok(Line::TooLarge);
                }
                return Ok(Line::Message(mem::take(&mut self.line)));
            }
        }
    }
}
