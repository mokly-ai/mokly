//! Typed frame probe publication diagnostics, separated from output-path failures.

use std::fmt;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use thiserror::Error;

/// Frame probe validation failure; the enclosing error always carries a document route.
#[derive(Debug, Error)]
pub enum FrameProbeFailure {
    /// Consumer-authored metadata cannot impersonate package boundary data.
    Reserved {
        /// Reserved attribute supplied by the author: a name of Mokly's
        /// source.
        attribute: Fixed,
    },
    /// The document has no place for the inert metadata and script.
    Head,
}

impl FrameProbeFailure {
    /// The text of the failure, as `Display` writes it: the crate tag, the
    /// reserved attribute name, and Mokly's words, all fixed.
    pub fn text(&self) -> MessageText {
        let tag = MessageText::from(fixed!("[mokly-static/frame_probe] "));
        match self {
            Self::Reserved { attribute } => tag
                .fixed(*attribute)
                .fixed(fixed!(" is reserved for Mokly.")),
            Self::Head => tag.fixed(fixed!("The rendered document has no head.")),
        }
    }
}

/// Writes [`FrameProbeFailure::text`].
impl fmt::Display for FrameProbeFailure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
