//! The text of each render graph failure: the crate tag and Mokly's words as
//! fixed parts, and each value, such as a path, a route, or the text of an
//! adapter or a worker failure, as input parts. `Display` writes the same
//! text, so each sentence has one copy.

use std::fmt;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use crate::error::{GraphError, InternalError};

/// The crate tag of a document, attempt, policy, HTML, or stylesheet failure.
const BUILD_INVALID: Fixed = fixed!("[mokly-graph/build-invalid] ");

impl GraphError {
    /// The text of the error, as `Display` writes it: the crate tag and
    /// Mokly's words are fixed, and the changed path is input. The message of
    /// a policy failure or of an unavailable resource, a runtime diagnostic,
    /// and each wrapped error keep their own parts. A fixed line feed
    /// separates the failures of an attempt.
    pub fn text(&self) -> MessageText {
        match self {
            Self::ResourceUnavailable { message, .. } => {
                MessageText::from(fixed!("[mokly-graph/resource-unavailable] "))
                    .append(message.clone())
            }
            Self::InputsChanged { path } => {
                MessageText::from(fixed!("[mokly-graph/input-changed] "))
                    .fixed(fixed!("input changed: "))
                    .input(path.display())
            }
            Self::Runtime { source } => {
                MessageText::from(fixed!("[mokly-graph/runtime] ")).append(source.text())
            }
            Self::Document { source, .. } => MessageText::from(BUILD_INVALID).append(source.text()),
            Self::Attempt { failures, .. } => failures.iter().enumerate().fold(
                MessageText::from(BUILD_INVALID),
                |text, (index, failure)| {
                    let text = if index == 0 {
                        text
                    } else {
                        text.fixed(fixed!("\n"))
                    };
                    text.append(failure.text())
                },
            ),
            Self::Invalid { message, .. } => {
                MessageText::from(BUILD_INVALID).append(message.clone())
            }
            Self::Html { source } => MessageText::from(BUILD_INVALID).append(source.text()),
            Self::Css { source } => MessageText::from(BUILD_INVALID).append(source.text()),
            Self::Internal(source) => {
                MessageText::from(fixed!("[mokly-graph/internal] ")).append(source.text())
            }
        }
    }
}

/// Writes [`GraphError::text`].
impl fmt::Display for GraphError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl InternalError {
    /// The text of the failure, as `Display` writes it: Mokly's words are
    /// fixed, and the route, the text of the adapter failure, and the text of
    /// the worker failure are input.
    pub fn text(&self) -> MessageText {
        match self {
            Self::ViewPassUnsupported => MessageText::from(fixed!(
                "the prepared generation does not support the static view pass"
            )),
            Self::ViewValidationStopped => {
                MessageText::from(fixed!("view validation stopped the comparison stream"))
            }
            Self::MissingViewClosure { route } => {
                MessageText::from(fixed!("comparison document closure is missing for "))
                    .input(route)
            }
            Self::PreparedRootConsumed => {
                MessageText::from(fixed!("prepared root was already consumed"))
            }
            Self::Provider { source } => {
                MessageText::from(fixed!("runtime adapter failed: ")).input_lines(source)
            }
            Self::PreparationPanicked => MessageText::from(fixed!("preparation failed")),
            Self::Workers { source } => {
                MessageText::from(fixed!("render workers could not start: ")).input(source)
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
