//! Expected runtime failures cross subsystem boundaries without display wrappers.
//!
//! The text of a diagnostic is [`RuntimeDiagnostic::text`]: the crate tag as a
//! fixed part, then the parts of its message. `Display` writes the same text,
//! so the tag has one copy.

use std::fmt;

use thiserror::Error;

use crate::fixed;
use crate::message_text::MessageText;

/// Stable runtime failure category retained by catalogue, CSS, and graph adapters.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum RuntimeCode {
    /// Consumer configuration failed.
    Configuration,
    /// A build-time input or ownership contract failed.
    Build,
    /// Consumer bundling or evaluation failed.
    Bundle,
    /// Consumer rendering failed.
    Render,
    /// A consumer request exceeded its deadline.
    Timeout,
    /// A required executable or package entry is absent.
    Unavailable,
    /// The sidecar reports a different package version.
    Version,
    /// The sidecar violated the framed protocol.
    Protocol,
    /// The command was cancelled.
    Cancelled,
}

/// One typed expected failure with its complete authored diagnostic text.
#[derive(Clone, Debug, Error, Eq, PartialEq)]
pub struct RuntimeDiagnostic {
    /// Category used to select terminal presentation without parsing text.
    pub code: RuntimeCode,
    /// Protocol text without internal crate prefixes: Mokly's words as fixed
    /// parts, and each value, such as a path or the text of the consumer's
    /// tools, as input.
    pub message: MessageText,
}

impl RuntimeDiagnostic {
    /// The text of the diagnostic, as `Display` writes it: the crate tag as a
    /// fixed part, then the parts of the message.
    pub fn text(&self) -> MessageText {
        MessageText::from(fixed!("[mokly-model/runtime] ")).append(self.message.clone())
    }
}

/// Writes [`RuntimeDiagnostic::text`].
impl fmt::Display for RuntimeDiagnostic {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
