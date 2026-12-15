//! Render graph errors preserve failures from each subsystem.

use std::path::PathBuf;
use std::result;

use mokly_catalogue::diagnostic::Warning;
use mokly_css::error::CssError;
use mokly_html::diagnostic_code::Code;
use mokly_html::error::HtmlError;
use mokly_model::runtime_diagnostic::RuntimeDiagnostic;
use thiserror::Error;

/// Render graph result.
pub type Result<T> = result::Result<T, GraphError>;

/// A failed candidate cannot be published or written.
#[derive(Debug, Error)]
pub enum GraphError {
    /// One historical resource could not pass checkout conversion.
    #[error("[mokly-graph/resource-unavailable] {message}")]
    ResourceUnavailable {
        /// Public resource route.
        route: String,
        /// Conversion diagnostic.
        message: String,
    },
    /// Opaque source bytes no longer match the generation that selected them.
    #[error("[mokly-graph/input-changed] input changed: {}", path.display())]
    InputsChanged {
        /// Captured source identity.
        path: PathBuf,
    },
    /// Expected consumer runtime failure with its terminal category intact.
    #[error("[mokly-graph/runtime] {source}")]
    Runtime {
        /// Typed consumer diagnostic, without internal display wrappers.
        source: RuntimeDiagnostic,
    },
    /// A document failure retains its entry identity across viewport and scheme jobs.
    #[error("[mokly-graph/build-invalid] {source}")]
    Document {
        /// Catalogue entry, without view axes.
        entry: String,
        /// Original typed failure.
        source: Box<GraphError>,
    },
    /// All failed workers and warnings are retained in authored route order.
    #[error("[mokly-graph/build-invalid] {}", .failures.iter().map(ToString::to_string).collect::<Vec<_>>().join("\n"))]
    Attempt {
        /// Original typed failures, in deterministic order.
        failures: Vec<GraphError>,
        /// Diagnostics produced before the attempt failed.
        warnings: Vec<Warning>,
    },
    /// Source or resource policy failed.
    #[error("[mokly-graph/build-invalid] {message}")]
    Invalid {
        /// Typed category for terminal presentation.
        code: Code,
        /// Source route or path.
        route: String,
        /// Complete user-facing diagnostic.
        message: String,
    },
    /// HTML composition failed.
    #[error("[mokly-graph/build-invalid] {source}")]
    Html {
        /// Original composition failure.
        source: HtmlError,
    },
    /// Stylesheet handling failed.
    #[error("[mokly-graph/build-invalid] {source}")]
    Css {
        /// Original stylesheet failure.
        source: CssError,
    },
    /// Internal infrastructure failed.
    #[error("[mokly-graph/internal] {0}")]
    Internal(#[from] InternalError),
}

impl GraphError {
    /// All warnings that must print before this failure.
    pub fn warnings(&self) -> Vec<Warning> {
        match self {
            Self::Document { source, .. } => source.warnings(),
            Self::Attempt { failures, warnings } => {
                let mut result = warnings.clone();
                for failure in failures {
                    result.extend(failure.warnings());
                }
                result
            }
            Self::Html { source } => source.warnings(),
            _ => Vec::new(),
        }
    }
}

/// Internal failures retain their error type.
#[derive(Debug, Error)]
pub enum InternalError {
    /// The static view pass requires direct access to a prepared session.
    #[error("the prepared generation does not support the static view pass")]
    ViewPassUnsupported,
    /// A failed view stopped the ordered comparison stream.
    #[error("view validation stopped the comparison stream")]
    ViewValidationStopped,
    /// A comparison slot had no closure from its document read.
    #[error("comparison document closure is missing for {route}")]
    MissingViewClosure {
        /// Planned route of the comparison slot.
        route: String,
    },
    /// A prepared root can be consumed by its owning worker only once.
    #[error("prepared root was already consumed")]
    PreparedRootConsumed,

    /// An injected runtime adapter failed.
    #[error("runtime adapter failed: {source}")]
    Provider {
        /// Original typed provider failure.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
    /// A preparation task unwound before returning a result.
    #[error("preparation failed")]
    PreparationPanicked,
    /// Worker creation failed.
    #[error("render workers could not start: {source}")]
    Workers {
        /// Original worker failure.
        source: rayon::ThreadPoolBuildError,
    },
}

pub(crate) fn invalid(route: &str, message: impl Into<String>) -> GraphError {
    GraphError::Invalid {
        code: Code::BuildInvalid,
        route: route.into(),
        message: message.into(),
    }
}
