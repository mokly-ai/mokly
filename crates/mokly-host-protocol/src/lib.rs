//! Wire types of version 1 of the line-delimited Host protocol.

use serde::Serialize;
use ts_rs::{TS, TypeVisitor};

/// One object on the command's standard output.
#[derive(Serialize, TS)]
#[serde(tag = "type", rename_all = "kebab-case")]
pub enum HostLine<'a> {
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
        #[ts(type = "null")]
        result: Option<()>,
        /// Rejection details, or null on success.
        error: Option<RequestError>,
    },
    /// The command is ending, and will write no other lines.
    Goodbye,
}

/// Current state of the checkout's serve process.
#[derive(Eq, PartialEq, Serialize, TS)]
#[serde(tag = "state", rename_all = "kebab-case")]
pub enum ServeState {
    /// Serve is starting.
    Starting,
    /// Serve is ready at its loopback URL.
    Ready {
        /// The URL reported by serve's listening line.
        url: String,
    },
    /// Serve exited successfully.
    Stopped {
        /// Delay in seconds before the next start.
        #[serde(rename = "retryInSeconds")]
        retry_in_seconds: u64,
    },
    /// Serve failed to start or exited unsuccessfully.
    Failed {
        /// Delay in seconds before the next start.
        #[serde(rename = "retryInSeconds")]
        retry_in_seconds: u64,
        /// Redacted launch reason or exit diagnostic, when available.
        message: Option<String>,
    },
}

/// An error in a request with a readable ID.
#[derive(Serialize, TS)]
pub struct RequestError {
    code: RequestErrorCode,
    message: &'static str,
}

/// The cause of a request rejection.
#[derive(Serialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum RequestErrorCode {
    /// The command could not read the request.
    InvalidRequest,
    /// The command does not support the request type.
    UnknownRequest,
}

impl RequestError {
    /// Report that the command could not read this request.
    pub fn invalid() -> Self {
        Self {
            code: RequestErrorCode::InvalidRequest,
            message: "The request could not be read.",
        }
    }

    /// Report a readable request whose type is unknown.
    pub fn unknown() -> Self {
        Self {
            code: RequestErrorCode::UnknownRequest,
            message: "The request type is not known.",
        }
    }
}

/// A request to version 1 of the host.
#[derive(Serialize, TS)]
#[serde(tag = "type", rename_all = "kebab-case")]
pub enum HostRequest<'a> {
    /// Start serve during a retry delay. The reply carries the same request ID.
    StartServe {
        /// The request ID, which the answer repeats.
        id: &'a str,
    },
}

/// Visit the root types of the host's TypeScript declarations.
pub fn visit_typescript_types(visitor: &mut impl TypeVisitor) {
    visitor.visit::<HostLine<'static>>();
    visitor.visit::<ServeState>();
    visitor.visit::<HostRequest<'static>>();
}

#[cfg(test)]
#[path = "_tests_/wire_tests.rs"]
mod wire_tests;
