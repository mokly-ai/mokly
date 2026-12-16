//! Output of version 1 of the line-delimited Host protocol.

use serde::Serialize;

/// One object on the command's standard output.
#[derive(Serialize)]
#[serde(tag = "type", rename_all = "kebab-case")]
pub(super) enum Line<'a> {
    /// The protocol version and CLI version.
    Hello {
        /// Version of the host protocol.
        #[serde(rename = "hostVersion")]
        host_version: u32,
        /// Version of the binary that runs the host.
        version: &'a str,
    },
    /// Current serve state.
    Serve {
        /// State and the fields that describe it.
        #[serde(flatten)]
        state: &'a ServeState,
    },
    /// Symbolic branch, or null when it cannot be reported.
    Branch {
        /// Branch name as sent by Connect.
        branch: Option<&'a str>,
    },
    /// Reply to one request.
    Answer {
        /// The request ID, unchanged.
        id: &'a str,
        /// Requests in this milestone have no result value.
        result: Option<()>,
        /// Rejection details, or null on success.
        error: Option<RequestError>,
    },
    /// The command is ending, and will write no other lines.
    Goodbye,
}

/// Current state of the checkout's serve process.
#[derive(Eq, PartialEq, Serialize)]
#[serde(tag = "state", rename_all = "kebab-case")]
pub(super) enum ServeState {
    /// Serve is starting.
    Starting,
    /// Serve is ready at its loopback URL.
    Ready {
        /// The URL reported by serve's listening line.
        url: String,
    },
    /// Serve ended or failed to start.
    Stopped {
        /// Delay in seconds before the next start.
        #[serde(rename = "retryInSeconds")]
        retry_in_seconds: u64,
        /// Last redacted error after a failed exit, when available.
        message: Option<String>,
    },
}

/// An error in a request with a readable ID.
#[derive(Serialize)]
pub(super) struct RequestError {
    code: RequestErrorCode,
    message: &'static str,
}

#[derive(Serialize)]
#[serde(rename_all = "kebab-case")]
enum RequestErrorCode {
    InvalidRequest,
}

impl RequestError {
    /// Report that the command could not read or handle this request.
    pub(super) fn invalid() -> Self {
        Self {
            code: RequestErrorCode::InvalidRequest,
            message: "The request could not be read.",
        }
    }
}

#[cfg(test)]
#[path = "_tests_/wire_tests.rs"]
mod wire_tests;
