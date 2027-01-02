//! Typed composition failures with authoring diagnostics.
//!
//! The text of each error is `HtmlError::text` in `error_text.rs`: the crate
//! tag and Mokly's words as fixed parts, and the values as input parts.
//! `Display` writes the same text, so each sentence has one copy.

use std::collections::BTreeMap;
use std::result;

use mokly_catalogue::diagnostic::Warning;
use mokly_model::catalogue::SourceLocation;
use mokly_model::error::ModelError;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::RuntimeDiagnostic;
use thiserror::Error;

use crate::diagnostic_code::Code;

/// Composition result.
pub type Result<T> = result::Result<T, HtmlError>;

/// A failed document never enters the render cache.
#[derive(Debug, Error)]
pub enum HtmlError {
    /// Expected consumer runtime failure with its terminal category intact.
    Runtime {
        /// Typed consumer diagnostic, without internal display wrappers.
        source: RuntimeDiagnostic,
    },
    /// A document-scoped failure from final link or control validation.
    Route {
        /// Portable referring route.
        route: String,
        /// Original typed failure.
        source: Box<HtmlError>,
    },
    /// Composition diagnostics survive a later failure.
    Attempt {
        /// Original typed failure.
        source: Box<HtmlError>,
        /// Warnings already produced by the failed render.
        warnings: Vec<Warning>,
        /// The repository files that Node loaded for the failed render of a base.
        repository_loads: BTreeMap<String, String>,
    },
    /// A render failure at one authored invocation.
    Located {
        /// Invocation coordinate, never an absolute path.
        location: SourceLocation,
        /// Original typed render failure.
        source: Box<HtmlError>,
    },
    /// Source-attributed authoring failure.
    Invalid {
        /// Stable authoring code.
        code: Code,
        /// Exact actionable detail: Mokly's words as fixed parts, and each
        /// value, such as an authored name, a path, or a quoted value, as
        /// input.
        message: MessageText,
        /// Invocation or source location.
        location: Option<SourceLocation>,
    },
    /// Props violate the shared schema contract.
    Props {
        /// Shared validation failure.
        source: ModelError,
    },
    /// A JavaScript render requires the sidecar implementation.
    FragmentUnavailable {
        /// Definition handle.
        handle: String,
    },
    /// An internal encoding failure retains its source.
    Internal(#[from] InternalError),
}

impl HtmlError {
    /// Expected runtime diagnostic beneath location and warning wrappers.
    pub fn runtime_diagnostic(&self) -> Option<&RuntimeDiagnostic> {
        match self {
            Self::Runtime { source } => Some(source),
            Self::Located { source, .. }
            | Self::Attempt { source, .. }
            | Self::Route { source, .. } => source.runtime_diagnostic(),
            _ => None,
        }
    }

    /// The nearest known authored coordinate, independent of wrapper errors.
    pub fn location(&self) -> Option<&SourceLocation> {
        match self {
            Self::Located { location, .. }
            | Self::Invalid {
                location: Some(location),
                ..
            } => Some(location),
            Self::Attempt { source, .. } | Self::Route { source, .. } => source.location(),
            _ => None,
        }
    }

    /// Attach one coordinate without adding duplicate source locations.
    pub fn at(self, location: SourceLocation) -> Self {
        if self.location().is_some() || self.runtime_diagnostic().is_some() {
            self
        } else {
            Self::Located {
                location,
                source: Box::new(self),
            }
        }
    }

    /// Retain composition warnings for the invocation's terminal report.
    pub fn warnings(&self) -> Vec<Warning> {
        match self {
            Self::Attempt { warnings, .. } => warnings.clone(),
            Self::Located { source, .. } | Self::Route { source, .. } => source.warnings(),
            _ => Vec::new(),
        }
    }

    /// The repository files that Node loaded before the failure, each with its digest.
    pub fn repository_loads(&self) -> BTreeMap<String, String> {
        match self {
            Self::Attempt {
                source,
                repository_loads,
                ..
            } => {
                let mut loads = repository_loads.clone();
                loads.extend(source.repository_loads());
                loads
            }
            Self::Located { source, .. } | Self::Route { source, .. } => source.repository_loads(),
            _ => BTreeMap::new(),
        }
    }

    /// Retain the repository files that Node loaded for the failed render.
    pub fn with_loads(self, repository_loads: BTreeMap<String, String>) -> Self {
        if repository_loads.is_empty() {
            return self;
        }
        Self::Attempt {
            source: Box::new(self),
            warnings: Vec::new(),
            repository_loads,
        }
    }
}

/// Internal failures without stringified source wrappers.
#[derive(Debug, Error)]
pub enum InternalError {
    /// A custom composer cannot consume another composer's prepared root.
    PreparedRootUnsupported,
    /// A prepared visual entry lost its admitted prop validator.
    MissingPropValidator {
        /// Entry whose schema should remain retained for this generation.
        entry: String,
    },
    /// An injected runtime adapter failed.
    Provider {
        /// Original typed provider failure.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
}

/// An authoring failure without a location. The message is a `fixed!`
/// sentence or a text of fixed words and input values.
pub(crate) fn invalid(code: Code, message: impl Into<MessageText>) -> HtmlError {
    HtmlError::Invalid {
        code,
        message: message.into(),
        location: None,
    }
}
