//! The error output of a browser: its last bytes, and the line that tells why
//! the browser stopped.

use tokio::io::AsyncReadExt;
use tokio::net::unix::pipe;

/// The bytes of the error output of the browser that the server keeps. After
/// its FATAL line, Chromium writes a stack trace of about 3 KiB.
const KEPT: usize = 16 * 1024;

/// The part of a line of Chromium that marks a FATAL error.
const FATAL: &str = ":FATAL:";

/// The line that ends a stack trace of Chromium.
const TRACE_END: &str = "[end of stack trace]";

/// Read the error output to its end, and keep its last bytes.
pub(super) async fn tail(mut stderr: pipe::Receiver) -> Vec<u8> {
    let mut kept = Vec::new();
    let mut chunk = [0; 4096];
    loop {
        match stderr.read(&mut chunk).await {
            Ok(0) | Err(_) => return kept,
            Ok(read) => {
                kept.extend_from_slice(&chunk[..read]);
                if kept.len() > KEPT {
                    kept.drain(..kept.len() - KEPT);
                }
            }
        }
    }
}

/// The error line of the kept output: its last line that holds `:FATAL:`,
/// or else its last line that holds text and does not end a stack trace.
pub(super) fn error_line(output: &[u8]) -> Option<String> {
    let text = String::from_utf8_lossy(output);
    let lines = || text.lines().map(str::trim);
    lines()
        .rfind(|line| line.contains(FATAL))
        .or_else(|| lines().rfind(|line| !line.is_empty() && *line != TRACE_END))
        .map(str::to_owned)
}
