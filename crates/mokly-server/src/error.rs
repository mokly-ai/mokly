//! Typed startup and internal delivery failures.

use std::borrow::Cow;
use std::io;

use mokly_catalogue::diagnostic::Warning;
use mokly_graph::error::GraphError;
use thiserror::Error;

/// Server operation result.
pub type Result<T> = std::result::Result<T, ServerError>;

/// Errors callers classify without inspecting text.
#[derive(Debug, Error)]
pub enum ServerError {
    /// No local port could be reserved.
    #[error("[mokly-server/bind] cannot bind 127.0.0.1 starting at port {port}: {source}")]
    Bind {
        /// Requested starting port.
        port: u16,
        /// Original socket error.
        source: io::Error,
    },
    /// A document render failed.
    #[error("[mokly-server/render] {source}")]
    Render {
        /// Original typed graph error.
        source: GraphError,
    },
    /// A hosted document cannot accept the frame probe.
    #[error("[mokly-server/frame_probe] {source}")]
    FrameProbe {
        /// Original publication failure and document route.
        source: Box<mokly_static::error::Error>,
        /// Private composition warnings that must print before the refusal.
        warnings: Vec<Warning>,
    },
    /// A temporary render passed its admission-to-completion deadline.
    #[error("[mokly-server/render] temporary render exceeded the ten-second deadline")]
    Deadline,
    /// A built viewer inventory or public state is invalid.
    #[error("[mokly-server/assets] viewer assets or catalogue state are invalid")]
    InvalidAssets,
    /// A previously reached preview resource no longer passes its live read check.
    #[error("[mokly-server/render] preview resource is unavailable")]
    PreviewResource,
    /// A temporary bundle exceeds the existing preview-store byte budget.
    #[error("[mokly-server/render] preview capacity is full")]
    PreviewCapacity,
    /// No accepted comparison can satisfy this selection.
    #[error("[mokly-server/changes] Changes evidence is not ready")]
    ChangesUnavailable,
    /// A source replacement fenced pending comparison work.
    #[error("[mokly-server/changes] comparison inputs were replaced")]
    ChangesReplaced,
    /// Retained comparisons fill their count or byte bound.
    #[error("[mokly-server/changes] comparison capacity is full")]
    ComparisonCapacity,
    /// Classification metadata cannot fit even in an empty generation.
    #[error("[mokly-server/changes] comparison metadata exceeds the 64 MiB limit")]
    ComparisonMetadataTooLarge,
    /// The native comparison failed with its original diagnostic.
    #[error("[mokly-server/changes] {source}")]
    Comparison {
        /// Typed comparison failure.
        source: Box<mokly_compare::error::Error>,
    },
    /// Internal IO, decoding, and task failures.
    #[error("[mokly-server/internal] {0}")]
    Internal(#[from] InternalError),
}

impl ServerError {
    /// The retained warnings to report before a failed render's diagnostic.
    pub(crate) fn render_warnings(&self) -> Option<Cow<'_, [Warning]>> {
        match self {
            Self::Render { source } => Some(Cow::Owned(source.warnings())),
            Self::FrameProbe { warnings, .. } => Some(Cow::Borrowed(warnings)),
            _ => None,
        }
    }
}

/// Original source types retained across the internal boundary.
#[derive(Debug, Error)]
pub enum InternalError {
    /// A live document map could not be prepared.
    #[error("could not prepare the live view")]
    LiveDocument {
        /// The map encoding failure.
        source: Box<mokly_static::error::Error>,
    },
    /// A declared document rendered without its composed tree.
    #[error("{route}: the rendered document has no composed tree")]
    MissingDocument {
        /// Declared document route.
        route: String,
    },
    /// A projected family member has no typed detail.
    #[error("missing projected detail for {path:?}")]
    MissingDetail {
        /// Missing entry path.
        path: String,
    },
    /// The shared detail encoder failed.
    #[error("cannot encode detail: {source}")]
    Detail {
        /// Original typed encoding failure.
        source: mokly_model::detail_encoding::EncodeError,
    },
    /// An injected runtime provider failed.
    #[error("runtime provider failed: {source}")]
    Provider {
        /// Original typed provider error.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
    /// Filesystem or socket operation failed.
    #[error("IO failed: {source}")]
    Io {
        /// Original failure.
        source: io::Error,
    },
    /// JSON decoding failed.
    #[error("JSON failed: {source}")]
    Json {
        /// Original failure.
        source: serde_json::Error,
    },
    /// The work of a blocking job panicked.
    #[error("worker panicked")]
    WorkerPanicked,
    /// A worker did not finish normally.
    #[error("worker failed: {source}")]
    Task {
        /// Original failure.
        source: tokio::task::JoinError,
    },
    /// An entity tag could not be encoded as an HTTP header.
    #[error("entity tag is not a valid HTTP header: {source}")]
    EntityTag {
        /// Original header conversion failure.
        source: axum::http::header::InvalidHeaderValue,
    },
}
