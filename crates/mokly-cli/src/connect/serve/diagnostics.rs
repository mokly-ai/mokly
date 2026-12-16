//! Relay serve stderr and retain its last redacted error block for the host.

use std::sync::Arc;

use tokio::io::{AsyncBufRead, AsyncBufReadExt, BufReader};
use tokio::process::ChildStderr;

use crate::connect::lines::Reporter;
use crate::connect::own_warnings::ConnectWarning;

/// A longer stderr line becomes one warning, so the terminal never shows a cut line.
const STDERR_LINE_BYTES: usize = 64 * 1024;

/// Relay stderr until it closes, then return the last redacted error block.
pub(super) async fn read_diagnostics(
    stderr: ChildStderr,
    reporter: Arc<Reporter>,
) -> Option<String> {
    relay(&mut BufReader::new(stderr), &reporter).await
}

async fn relay(
    reader: &mut (dyn AsyncBufRead + Unpin + Send),
    reporter: &Reporter,
) -> Option<String> {
    let mut line = Vec::new();
    let mut overflow = false;
    let mut error = ErrorBlock::default();
    loop {
        let input = match reader.fill_buf().await {
            Ok(input) => input,
            Err(source) => {
                reporter.warning(ConnectWarning::ServeOutputReadFailed(&source));
                return error.last;
            }
        };
        if input.is_empty() {
            break;
        }
        let newline = input.iter().position(|byte| *byte == b'\n');
        let count = newline.unwrap_or(input.len());
        let retained = count.min(STDERR_LINE_BYTES - line.len());
        line.extend_from_slice(&input[..retained]);
        overflow |= retained < count;
        reader.consume(count + usize::from(newline.is_some()));
        if newline.is_some() {
            error.relay(&line, overflow, reporter);
            line.clear();
            overflow = false;
        }
    }
    if !line.is_empty() {
        error.relay(&line, overflow, reporter);
    }
    error.last
}

/// Retain the first 64 KiB of the last error, including continuation line feeds.
/// Cut only between UTF-8 characters. An overlong line gives a warning instead.
/// If that line starts a new error, the previous error is no longer current.
#[derive(Default)]
struct ErrorBlock {
    last: Option<String>,
    open: bool,
}

impl ErrorBlock {
    fn relay(&mut self, line: &[u8], overflow: bool, reporter: &Reporter) {
        let warning = line.starts_with(b"[mokly/warning]");
        let starts_error = line.starts_with(b"[mokly/") && !warning;
        if overflow {
            reporter.warning(ConnectWarning::ServeLineTooLong);
            if starts_error {
                self.last = None;
            }
            self.open = false;
            return;
        }
        let raw = String::from_utf8_lossy(line.strip_suffix(b"\r").unwrap_or(line));
        let redacted = reporter.serve_stderr(&raw);
        let redacted = redacted.as_str().strip_suffix('\n').unwrap_or(&redacted);
        if starts_error {
            self.last = Some(String::new());
            self.open = true;
            self.append(redacted, false);
        } else if warning {
            self.open = false;
        } else if self.open {
            self.append(redacted, true);
        }
    }

    fn append(&mut self, text: &str, continuation: bool) {
        let Some(last) = &mut self.last else {
            return;
        };
        if continuation && last.len() < STDERR_LINE_BYTES {
            last.push('\n');
        }
        let retained = text.floor_char_boundary((STDERR_LINE_BYTES - last.len()).min(text.len()));
        last.push_str(&text[..retained]);
        self.open = retained == text.len() && last.len() < STDERR_LINE_BYTES;
    }
}

#[cfg(test)]
#[path = "_tests_/diagnostics_tests.rs"]
mod diagnostics_tests;
