//! The text of each composition failure: the crate tag and Mokly's words as
//! fixed parts, and each value, such as a route, a path, a line and column,
//! or a handle, as input parts. `Display` writes the same text, so each
//! sentence has one copy.

use std::fmt;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use crate::diagnostic_code::Code;
use crate::error::{HtmlError, InternalError};

/// The crate tag of a failure that a route or a source location wraps.
const PLACED: Fixed = fixed!("[mokly-html] ");

impl HtmlError {
    /// The text of the error, as `Display` writes it: the crate tag and
    /// Mokly's words are fixed, and the route, the location, and the handle
    /// are input. A wrapped error, the message of an authoring failure, a
    /// runtime diagnostic, a props failure, and an internal failure keep
    /// their own parts.
    pub fn text(&self) -> MessageText {
        match self {
            Self::Runtime { source } => {
                MessageText::from(fixed!("[mokly-html/runtime] ")).append(source.text())
            }
            Self::Route { route, source } => MessageText::from(PLACED)
                .input(route)
                .fixed(fixed!(": "))
                .append(source.text()),
            Self::Attempt { source, .. } => {
                MessageText::from(Code::BuildInvalid.tag()).append(source.text())
            }
            Self::Located { location, source } => MessageText::from(PLACED)
                .input(&location.path)
                .fixed(fixed!(":"))
                .input(location.line)
                .fixed(fixed!(":"))
                .input(location.column)
                .fixed(fixed!(": "))
                .append(source.text()),
            Self::Invalid { code, message, .. } => {
                MessageText::from(code.tag()).append(message.clone())
            }
            Self::Props { source } => {
                MessageText::from(fixed!("[mokly-html/props] ")).append(source.text())
            }
            Self::FragmentUnavailable { handle } => {
                MessageText::from(fixed!("[mokly-html/render-failed] "))
                    .fixed(fixed!("JavaScript rendering is unavailable for "))
                    .input(handle)
            }
            Self::Internal(source) => {
                MessageText::from(fixed!("[mokly-html/internal] ")).append(source.text())
            }
        }
    }
}

/// Writes [`HtmlError::text`].
impl fmt::Display for HtmlError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl InternalError {
    /// The text of the failure, as `Display` writes it: Mokly's words are
    /// fixed, and the entry and the text of the adapter failure are input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::PreparedRootUnsupported => {
                MessageText::from(fixed!("prepared root is unsupported by this composer"))
            }
            Self::MissingPropValidator { entry } => {
                MessageText::from(fixed!("prepared prop validator is missing for ")).input(entry)
            }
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

#[cfg(test)]
#[path = "_tests_/error_text_tests.rs"]
mod error_text_tests;
