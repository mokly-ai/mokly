//! Read the listening address and ready state from Serve's JSON report.

use std::net::SocketAddr;

use serde_json::Value;

/// Maximum Serve report line length in bytes, including the line ending.
pub(super) const REPORT_BYTES: usize = 1024;

/// A fresh report for one Serve process.
#[derive(Default)]
pub(super) struct JsonReport {
    address: Option<SocketAddr>,
}

impl JsonReport {
    /// Return the loopback address once the catalogue is ready at that address.
    pub(super) fn ready(&mut self, line: &[u8]) -> Option<SocketAddr> {
        if line.len() > REPORT_BYTES {
            return None;
        }
        let report: Value = serde_json::from_slice(line).ok()?;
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
