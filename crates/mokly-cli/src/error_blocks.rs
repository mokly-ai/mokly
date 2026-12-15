//! Error blocks keep the category of each printed error beside its text, so the
//! build state of Serve lists the same errors that the terminal prints.

use mokly_model::build_state::BuildDiagnostic;

use crate::codes::Code;
use crate::output::{Mode, Style};
use crate::redaction::{Message, Redactor, SafeText};

/// One error as a reporter prints it: its category and its text, with every line feed.
pub struct ErrorBlock {
    /// The terminal category of the error.
    pub code: Code,
    /// The printed text, which ends with a line feed.
    pub text: SafeText,
}

impl Style {
    /// Render one typed error as [`Style::error`] does, and keep its category.
    pub fn block(
        &self,
        code: Code,
        message: impl Into<Message>,
        redactor: &Redactor,
    ) -> ErrorBlock {
        ErrorBlock {
            code,
            text: self.error(code, message, redactor),
        }
    }
}

/// The printed text of the blocks, in order.
pub fn text(blocks: Vec<ErrorBlock>) -> SafeText {
    blocks.into_iter().map(|block| block.text).collect()
}

/// The plain style, in which each error prints as `[mokly/{code}] {message}`.
pub fn plain() -> Style {
    Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    }
}

/// The build state records of blocks that the plain style printed: each keeps its
/// category and its text without the final line feed.
pub fn records(blocks: Vec<ErrorBlock>) -> Vec<BuildDiagnostic> {
    blocks
        .into_iter()
        .map(|block| {
            let text = block.text.as_str();
            BuildDiagnostic {
                code: block.code.presentation().0.as_str().into(),
                text: text.strip_suffix('\n').unwrap_or(text).into(),
            }
        })
        .collect()
}

#[cfg(test)]
#[path = "_tests_/error_blocks_tests.rs"]
mod error_blocks_tests;
