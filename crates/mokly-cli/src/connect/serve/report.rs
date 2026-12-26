//! Read the listening address and ready state from Serve's JSON report.

use std::net::SocketAddr;
use std::sync::Arc;

use serde_json::Value;
use tokio::io::{AsyncBufRead, AsyncBufReadExt};

use crate::connect::lines::Reporter;
use crate::connect::own_warnings::ConnectWarning;

/// Maximum Serve report line length in bytes, including the line ending.
const REPORT_BYTES: usize = 1024;

/// A fresh report for one Serve process.
pub(super) struct JsonReport {
    address: Option<SocketAddr>,
    reporter: Arc<Reporter>,
    line: Vec<u8>,
    too_long: bool,
}

impl JsonReport {
    /// Create a report reader with the command output reporter.
    pub(super) fn new(reporter: Arc<Reporter>) -> Self {
        Self {
            address: None,
            reporter,
            line: Vec::with_capacity(REPORT_BYTES),
            too_long: false,
        }
    }

    /// Read Serve output until a ready line releases its loopback address.
    pub(super) async fn read_ready(
        &mut self,
        stdout: &mut (dyn AsyncBufRead + Send + Unpin),
    ) -> Option<SocketAddr> {
        loop {
            let input = stdout.fill_buf().await.ok()?;
            if input.is_empty() {
                return None;
            }
            let newline = input.iter().position(|byte| *byte == b'\n');
            let count = newline.map_or(input.len(), |index| index + 1);
            self.too_long |= self.line.len().saturating_add(count) > REPORT_BYTES;
            let retained = count.min(REPORT_BYTES.saturating_sub(self.line.len()));
            self.line.extend_from_slice(&input[..retained]);
            stdout.consume(count);
            if newline.is_some() {
                let address = if self.too_long {
                    self.reporter.warning(ConnectWarning::ReportLineTooLong);
                    None
                } else {
                    self.ready()
                };
                self.line.clear();
                self.too_long = false;
                if address.is_some() {
                    return address;
                }
            }
        }
    }

    /// Release the loopback address after a valid listening and ready pair.
    fn ready(&mut self) -> Option<SocketAddr> {
        let report: Value = serde_json::from_slice(&self.line).ok()?;
        match report.get("state")?.as_str()? {
            "listening" => {
                let url = report.get("url")?.as_str()?;
                let address: SocketAddr = url.strip_prefix("http://")?.parse().ok()?;
                if address.ip().is_loopback() {
                    self.address = Some(address);
                }
                None
            }
            "ready" => self.address.take(),
            _ => None,
        }
    }
}

#[cfg(test)]
#[path = "_tests_/report_tests.rs"]
mod report_tests;
