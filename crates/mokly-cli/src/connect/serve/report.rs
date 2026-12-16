//! Read readiness and the exit report from Serve's JSON lines.

use std::net::SocketAddr;
use std::sync::Arc;

use serde_json::Value;
use tokio::io::{AsyncBufRead, AsyncBufReadExt};

use crate::connect::lines::Reporter;
use crate::connect::own_warnings::ConnectWarning;

/// Maximum Serve report line length in bytes, including the line ending.
const REPORT_BYTES: usize = 1024;

/// What Serve reported before it exited.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(super) enum ReportOutcome {
    /// Serve sent no known state.
    NoState,
    /// Serve sent a known state without reporting failure.
    KnownState,
    /// Serve reported failure explicitly.
    Failed,
}

/// A fresh report for one Serve process, including any partially read line.
pub(super) struct JsonReport {
    address: Option<SocketAddr>,
    outcome: ReportOutcome,
    line: Vec<u8>,
    too_long: bool,
    reporter: Arc<Reporter>,
}

enum ReadLine {
    Ready(SocketAddr),
    Other,
    TooLong,
}

impl JsonReport {
    /// Create a report reader with the command output reporter.
    pub(super) fn new(reporter: Arc<Reporter>) -> Self {
        Self {
            address: None,
            outcome: ReportOutcome::NoState,
            line: Vec::with_capacity(REPORT_BYTES),
            too_long: false,
            reporter,
        }
    }

    /// Read Serve output until a ready line releases its loopback address.
    pub(super) async fn read_ready(
        &mut self,
        stdout: &mut (dyn AsyncBufRead + Send + Unpin),
    ) -> Option<SocketAddr> {
        while let Some(line) = self.read_line(stdout).await {
            match line {
                ReadLine::Ready(address) => return Some(address),
                ReadLine::TooLong => self.reporter.warning(ConnectWarning::ReportLineTooLong),
                ReadLine::Other => {}
            }
        }
        None
    }

    /// Record reports left in the pipe after exit without publishing events or warnings.
    pub(super) async fn drain(&mut self, stdout: &mut (dyn AsyncBufRead + Send + Unpin)) {
        while self.read_line(stdout).await.is_some() {}
    }

    /// Return the outcome recorded from the lines read so far.
    pub(super) fn outcome(&self) -> ReportOutcome {
        self.outcome
    }

    /// Consume one complete line and retain its prefix across cancellation.
    async fn read_line(
        &mut self,
        stdout: &mut (dyn AsyncBufRead + Send + Unpin),
    ) -> Option<ReadLine> {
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
                let line = if self.too_long {
                    ReadLine::TooLong
                } else {
                    self.record_line().map_or(ReadLine::Other, ReadLine::Ready)
                };
                self.line.clear();
                self.too_long = false;
                return Some(line);
            }
        }
    }

    /// Record each known state and release the address after a valid listening and ready pair.
    fn record_line(&mut self) -> Option<SocketAddr> {
        let report: Value = serde_json::from_slice(&self.line).ok()?;
        let state = report.get("state")?.as_str()?;
        self.outcome = match (self.outcome, state) {
            (_, "failed") | (ReportOutcome::Failed, _) => ReportOutcome::Failed,
            (_, "listening" | "ready" | "stopped") => ReportOutcome::KnownState,
            (outcome, _) => outcome,
        };
        match state {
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
