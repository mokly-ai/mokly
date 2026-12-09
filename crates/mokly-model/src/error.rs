//! Model error contract.
//!
//! The text of each error is [`ModelError::text`]: the crate tag and Mokly's
//! words as fixed parts, and the values as input parts. `Display` writes the
//! same text, so each sentence has one copy.

use std::fmt;

use serde_json::Error;
use thiserror::Error;

use crate::diagnostic::Diagnostic;
use crate::fixed;
use crate::message_text::MessageText;

/// Model operation result.
pub type Result<T> = std::result::Result<T, ModelError>;

/// Failures that callers can classify without parsing text.
#[derive(Debug, Error)]
pub enum ModelError {
    /// An authored schema violates the supported profile.
    Schema(Diagnostic),
    /// Props violate the schema or the plain-data limits.
    Props(Diagnostic),
    /// A serialization implementation failed.
    Internal(#[from] InternalError),
}

/// Internal failures retain their original source type.
#[derive(Debug, Error)]
pub enum InternalError {
    /// JSON serialization failed.
    Json {
        /// Original JSON error.
        source: Error,
    },
}

impl ModelError {
    /// The text of the error, as `Display` writes it: the crate tag is fixed,
    /// and the diagnostic or the internal failure keeps its own parts.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Schema(diagnostic) => {
                MessageText::from(fixed!("[mokly-model/schema] ")).append(diagnostic.text())
            }
            Self::Props(diagnostic) => {
                MessageText::from(fixed!("[mokly-model/props] ")).append(diagnostic.text())
            }
            Self::Internal(source) => {
                MessageText::from(fixed!("[mokly-model/internal] ")).append(source.text())
            }
        }
    }
}

/// Writes [`ModelError::text`].
impl fmt::Display for ModelError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl InternalError {
    /// The text of the failure, as `Display` writes it: Mokly's words are
    /// fixed, and the text of the JSON error is input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Json { source } => {
                MessageText::from(fixed!("JSON serialization failed: ")).input(source)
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
