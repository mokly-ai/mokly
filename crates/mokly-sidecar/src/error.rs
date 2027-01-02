//! Fail-closed sidecar error categories.
//!
//! The text of each error is `Error::text` in `error_text.rs`: the crate tag
//! and Mokly's words as fixed parts, and the values as input parts.
//! `Display` writes the same text, so each tag and each sentence has one
//! copy.

use std::collections::BTreeMap;
use std::io;

use mokly_model::message_text::MessageText;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use ts_rs::TS;

use crate::diagnostics::DefinitionCode;
use crate::failed_lookups::{FailedLookups, PostcssRepairs};
use crate::methods::Call;
use crate::postcss_failure::PostcssFailure;

/// Sidecar client operation result.
pub type Result<T> = std::result::Result<T, Error>;

/// Sidecar failures presented by the CLI as build-invalid.
#[derive(Debug, Error)]
pub enum Error {
    /// The consumer processor reported a catalogued configuration or plugin failure.
    Postcss {
        /// Structured processor failure.
        source: PostcssFailure,
        /// The files and folders whose change can repair the failure.
        repairs: Box<PostcssRepairs>,
    },
    /// A request's process crashed on both attempts.
    RequestCrashed {
        /// Request's own error category.
        kind: FailureKind,
        /// Complete source and view attribution.
        call: Box<Call>,
    },
    /// The command cancelled its pending and queued sidecar work.
    Cancelled,
    /// A failed reap ended background head returns for this pool's lifetime.
    HeadReturnDisabled {
        /// The original process termination failure.
        source: Box<Error>,
    },
    /// Node, the sidecar entry, or its source directory is unavailable.
    Unavailable {
        /// Unavailable program, sidecar entry, or source directory.
        part: String,
    },
    /// Hello reported another package version.
    Version {
        /// Binary package version.
        expected: String,
        /// Sidecar package version.
        actual: String,
    },
    /// A malformed or unsupported frame was received.
    Protocol(ProtocolError),
    /// The process exited during a request.
    Crashed,
    /// A request failed in the sidecar.
    Remote {
        /// Typed remote category.
        code: RemoteCode,
        /// Diagnostic detail returned by the sidecar.
        message: String,
        /// The files whose change can repair the failure.
        lookups: Option<FailedLookups>,
        /// The files that changed during the request, with their states at its end.
        changed_layouts: BTreeMap<String, Option<String>>,
        /// The repository files that Node loaded for a failed render of a base.
        repository_loads: BTreeMap<String, String>,
    },
    /// A request exceeded the deadline on both attempts.
    RequestTimeout {
        /// Complete source and view attribution.
        call: Box<Call>,
        /// Applied deadline.
        deadline_ms: u64,
        /// Last known PostCSS phase timings, when this was a stylesheet request.
        phase: Option<MessageText>,
    },
    /// A single process exchange exceeded its deadline.
    Timeout {
        /// Applied deadline.
        deadline_ms: u64,
        /// Last known PostCSS phase timings.
        phase: Option<MessageText>,
    },
    /// The transport implementation failed.
    Internal(#[from] InternalError),
}

impl Error {
    /// A request needs a process with empty native module caches.
    pub(crate) fn fresh_worker_required(&self) -> bool {
        matches!(
            self,
            Self::Remote {
                code: RemoteCode::Request(RequestCode::FreshWorkerRequired),
                ..
            }
        )
    }
}

/// Error category retained after a sidecar crashes twice.
#[derive(Debug)]
pub enum FailureKind {
    /// Bundling, evaluation, or PostCSS request.
    Bundle,
    /// Component, screen, story, or page request.
    Render,
}

impl FailureKind {
    pub(crate) fn for_call(call: &Call) -> Self {
        match call {
            Call::Bundle(_)
            | Call::ReadStorybook(_)
            | Call::RestoreGeneration(_)
            | Call::Describe(_)
            | Call::ProcessCss(_)
            | Call::TransformViteCss(_)
            | Call::CssModules(_)
            | Call::Bindings(_)
            | Call::Dispose(_)
            | Call::PrepareContext(_)
            | Call::DisposeContext(_) => Self::Bundle,
            Call::Hello(_)
            | Call::RenderScreen(_)
            | Call::RenderComponent(_)
            | Call::RenderStory(_)
            | Call::RenderPage(_)
            | Call::Shutdown(_) => Self::Render,
        }
    }
}

/// Malformed protocol reasons; each requires replacing the sidecar.
#[derive(Debug, Error)]
pub enum ProtocolError {
    /// A frame exceeds the byte limit.
    Oversized {
        /// Maximum frame bytes excluding LF.
        limit: usize,
    },
    /// JSON, UTF-8, envelope or payload decoding failed.
    Json {
        /// Original parser error.
        source: serde_json::Error,
    },
    /// EOF occurred inside a frame.
    Truncated,
    /// The first response was not the hello response.
    Handshake,
}

/// Remote failure categories; authoring diagnostics retain their own code.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, Error, TS)]
#[serde(untagged)]
pub enum RemoteCode {
    /// Request execution or framing failure.
    #[error("{0}")]
    Request(RequestCode),
    /// Source-attributed authoring failure.
    #[error("{0}")]
    Definition(DefinitionCode),
}

impl RemoteCode {
    /// Whether a valid error reply leaves this session reusable.
    pub fn reusable(self) -> bool {
        !matches!(
            self,
            Self::Request(RequestCode::SidecarProtocol | RequestCode::FreshWorkerRequired)
        )
    }
}

/// Request outcomes a Node sidecar sends in the error envelope.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, Error, TS)]
#[serde(rename_all = "kebab-case")]
pub enum RequestCode {
    /// Bundling or module evaluation failed.
    BundleFailed,
    /// A render failed.
    RenderFailed,
    /// The peer rejected the protocol.
    SidecarProtocol,
    /// Retry the request on a fresh process before loading native modules.
    FreshWorkerRequired,
}

/// Transport source failures.
#[derive(Debug, Error)]
pub enum InternalError {
    /// An I/O operation failed.
    Io {
        /// Original error.
        source: io::Error,
    },
    /// A process-group operation failed.
    Platform {
        /// Original platform error.
        source: mokly_platform::error::Error,
    },
}
