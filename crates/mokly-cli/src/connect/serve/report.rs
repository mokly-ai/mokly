//! Recognize the current serve startup report.

use std::net::SocketAddr;
use std::process::Command;

/// Select and read a serve readiness report without changing the supervisor.
pub trait ServeReport: Send + Sync {
    /// Add the arguments and environment settings for this report.
    fn configure(&self, command: &mut Command);
    /// Read a loopback address from one successful readiness line.
    fn ready(&self, line: &str) -> Option<SocketAddr>;
}

/// Read the first listening line of plain serve output.
pub struct PlainReport;

impl ServeReport for PlainReport {
    fn configure(&self, command: &mut Command) {
        command.env("MOKLY_OUTPUT", "plain");
    }

    fn ready(&self, line: &str) -> Option<SocketAddr> {
        let address = line.strip_prefix("Mokly listening at http://")?;
        let address = address.strip_suffix(" (watching)").unwrap_or(address);
        let address: SocketAddr = address.parse().ok()?;
        address.ip().is_loopback().then_some(address)
    }
}

#[cfg(test)]
#[path = "_tests_/report_tests.rs"]
mod report_tests;
