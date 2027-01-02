//! Render graph errors preserve failures from each subsystem.
//!
//! The text of each error is `GraphError::text` in `error_text.rs`: the crate
//! tag and Mokly's words as fixed parts, and the values as input parts.
//! `Display` writes the same text, so each sentence has one copy.

use std::path::PathBuf;
use std::result;

use mokly_catalogue::diagnostic::Warning;
use mokly_css::error::CssError;
use mokly_html::diagnostic_code::Code;
use mokly_html::error::HtmlError;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::RuntimeDiagnostic;
use mokly_source_interface::error::SourceError;
use thiserror::Error;

/// Render graph result.
pub type Result<T> = result::Result<T, GraphError>;

/// A failed candidate cannot be published or written.
#[derive(Debug, Error)]
pub enum GraphError {
    /// One historical resource could not pass checkout conversion.
    ResourceUnavailable {
        /// Public resource route.
        route: String,
        /// Conversion diagnostic: the text of the source tree, as input.
        message: MessageText,
    },
    /// Opaque source bytes no longer match the generation that selected them.
    InputsChanged {
        /// Captured source identity.
        path: PathBuf,
    },
    /// Expected consumer runtime failure with its terminal category intact.
    Runtime {
        /// Typed consumer diagnostic, without internal display wrappers.
        source: RuntimeDiagnostic,
    },
    /// A document failure retains its entry identity across viewport and scheme jobs.
    Document {
        /// Catalogue entry, without view axes.
        entry: String,
        /// Original typed failure.
        source: Box<GraphError>,
    },
    /// All failed workers and warnings are retained in authored route order.
    Attempt {
        /// Original typed failures, in deterministic order.
        failures: Vec<GraphError>,
        /// Diagnostics produced before the attempt failed.
        warnings: Vec<Warning>,
    },
    /// Source or resource policy failed.
    Invalid {
        /// Typed category for terminal presentation.
        code: Code,
        /// Source route or path.
        route: String,
        /// Complete user-facing diagnostic: Mokly's words as fixed parts, and
        /// each value, such as a route, a path, a URL, or the text of another
        /// library, as input.
        message: MessageText,
    },
    /// HTML composition failed.
    Html {
        /// Original composition failure.
        source: HtmlError,
    },
    /// Stylesheet handling failed.
    Css {
        /// Original stylesheet failure.
        source: CssError,
    },
    /// Internal infrastructure failed.
    Internal(#[from] InternalError),
}

impl GraphError {
    /// The failure of a base read whose file no longer holds the bytes of the base commit.
    /// `path` is the path in the repository.
    pub fn base_changed(path: PathBuf) -> Self {
        Self::Internal(InternalError::Provider {
            source: Box::new(SourceError::BaseChanged { path }),
        })
    }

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
    ViewPassUnsupported,
    /// A failed view stopped the ordered comparison stream.
    ViewValidationStopped,
    /// A comparison slot had no closure from its document read.
    MissingViewClosure {
        /// Planned route of the comparison slot.
        route: String,
    },
    /// A prepared root can be consumed by its owning worker only once.
    PreparedRootConsumed,

    /// An injected runtime adapter failed.
    Provider {
        /// Original typed provider failure.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
    /// A preparation task unwound before returning a result.
    PreparationPanicked,
    /// Worker creation failed.
    Workers {
        /// Original worker failure.
        source: rayon::ThreadPoolBuildError,
    },
}

/// A source or resource policy failure at a route. The message is a `fixed!`
/// sentence or a text of fixed words and input values.
pub(crate) fn invalid(route: &str, message: impl Into<MessageText>) -> GraphError {
    GraphError::Invalid {
        code: Code::BuildInvalid,
        route: route.into(),
        message: message.into(),
    }
}

/// A document route that the generation does not plan.
pub(crate) fn absent_route(route: &str) -> GraphError {
    invalid(
        route,
        fixed!("document route is absent from this generation"),
    )
}
