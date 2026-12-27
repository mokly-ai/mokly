//! Catalogue error categories. Expected source diagnostics are structured data.
//!
//! The text of each error is [`CatalogueError::text`]: the crate tag and
//! Mokly's words as fixed parts, and the values as input parts. `Display`
//! writes the same text, so each sentence has one copy.

use std::fmt;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::RuntimeDiagnostic;
use thiserror::Error;

use crate::diagnostic::{Issue, Warning};

/// Catalogue operation result.
pub type Result<T> = std::result::Result<T, CatalogueError>;

/// Errors callers classify before choosing their terminal presentation.
#[derive(Debug, Error)]
pub enum CatalogueError {
    /// Expected consumer runtime failure with its terminal category intact.
    Runtime {
        /// Typed consumer diagnostic, without internal display wrappers.
        source: RuntimeDiagnostic,
        /// The adapter failure that the diagnostic describes, for a caller that reads its
        /// typed data. No text prints it.
        cause: Option<Box<dyn std::error::Error + Send + Sync>>,
    },
    /// No default configuration exists in any searched directory.
    ConfigMissing {
        /// Searched directories, nearest first.
        searched: Vec<String>,
    },
    /// Invalid or unreadable configuration or root discovery.
    Config(Issue),
    /// Authored catalogue failed validation; warnings produced so far are retained.
    Invalid {
        /// Root-cause validation issues in deterministic order.
        issues: Vec<Issue>,
        /// Warnings raised before the failure.
        warnings: Vec<Warning>,
    },
    /// An internal adapter failure retains its source.
    Internal(#[from] InternalError),
}

/// Typed internal failures, without stringified wrappers.
#[derive(Debug, Error)]
pub enum InternalError {
    /// An injected runtime adapter failed.
    Provider {
        /// Original typed provider failure.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
}

impl CatalogueError {
    /// The text of the error, as `Display` writes it: the crate tag and
    /// Mokly's words are fixed, and each value is input. The searched
    /// directories and the provider failure are input. A configuration issue
    /// and a runtime diagnostic keep their own parts.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Runtime { source, .. } => {
                MessageText::from(fixed!("[mokly-catalogue/runtime] ")).append(source.text())
            }
            Self::ConfigMissing { searched } => {
                MessageText::from(fixed!("[mokly-catalogue/config-missing] "))
                    .fixed(fixed!("no mokly.config.json found; searched: "))
                    .input(searched.join(", "))
            }
            Self::Config(issue) => MessageText::from(fixed!("[mokly-catalogue/config-invalid] "))
                .append(issue.message.clone()),
            Self::Invalid { .. } => MessageText::from(fixed!("[mokly-catalogue/build-invalid] "))
                .fixed(fixed!("catalogue validation failed")),
            Self::Internal(source) => {
                MessageText::from(fixed!("[mokly-catalogue/internal] ")).append(source.text())
            }
        }
    }
}

/// Writes [`CatalogueError::text`].
impl fmt::Display for CatalogueError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl InternalError {
    /// The text of the failure, as `Display` writes it: Mokly's words are
    /// fixed, and the text of the provider failure is input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Provider { source } => {
                MessageText::from(fixed!("runtime adapter failed: ")).input_lines(source)
            }
        }
    }
}

/// Writes [`InternalError::text`].
impl fmt::Display for InternalError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
