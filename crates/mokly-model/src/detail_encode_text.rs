//! The text of a detail encoding failure: the crate tag and Mokly's words as
//! fixed parts, and each value, such as a family path or the text of
//! `serde_json`, as input parts. `Display` writes the same text, so each
//! sentence has one copy.

use std::fmt;

use crate::detail_encoding::EncodeError;
use crate::escaped_input::Escape;
use crate::fixed;
use crate::fixed::Fixed;
use crate::message_text::MessageText;

impl EncodeError {
    /// The text of the error, as `Display` writes it: the crate tag, Mokly's
    /// words, and the rule that a placement breaks are fixed. Each path,
    /// Debug-quoted, and the text of `serde_json` are input. A model error
    /// keeps its own parts.
    pub fn text(&self) -> MessageText {
        match self {
            Self::TooLarge { path } => MessageText::from(fixed!("Family \""))
                .escaped_input(path, Escape::Debug)
                .fixed(fixed!(
                    "\" exceeds the 64 MiB detail file limit. Move variants to another entry, or pass less nested data."
                )),
            Self::Placement { path, reason } => internal(fixed!("Cannot encode detail \""))
                .escaped_input(path, Escape::Debug)
                .fixed(fixed!("\": "))
                .fixed(*reason)
                .fixed(fixed!(".")),
            Self::Model(source) => {
                MessageText::from(fixed!("[mokly-model/detail] ")).append(source.text())
            }
            Self::Slots => internal(fixed!("Canonical detail lacks the expected identity slots")),
            Self::Json(source) => {
                internal(fixed!("Cannot read canonical detail identity slots: ")).input(source)
            }
        }
    }
}

/// The text of an internal failure: the crate tag as its own fixed part, then
/// Mokly's words. A reader that leaves the tag out keeps the words fixed.
fn internal(words: Fixed) -> MessageText {
    MessageText::from(fixed!("[mokly-model/internal] ")).fixed(words)
}

/// Writes [`EncodeError::text`].
impl fmt::Display for EncodeError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
