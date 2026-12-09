//! Serve's diagnostic lines: each line is redacted once, bounded in rich
//! mode, and written through the terminal owner that erases progress first.

use std::sync::Arc;

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::{Message, Redactor};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_sidecar::workers::Diagnostics;

use crate::diagnostic_lines::DiagnosticLines;
use crate::terminal::Terminal;

/// The diagnostic stream of Serve. The fixed words of a sidecar diagnostic
/// stay fixed, and the text of the sidecar child process is input.
pub(super) struct ServeDiagnostics {
    /// The progress owner, which erases an animated label before each line.
    pub(super) terminal: Arc<dyn Terminal>,
    /// The redactor of the command.
    pub(super) redactor: Arc<Redactor>,
    /// The output style of the command.
    pub(super) style: Style,
}

impl Diagnostics for ServeDiagnostics {
    fn emit(&self, message: &MessageText) {
        self.line(&Message::new().text(message));
    }
}

impl DiagnosticLines for ServeDiagnostics {
    fn line(&self, message: &Message) {
        let safe = self.redactor.redact(message);
        let mut text = if self.style.mode == Mode::Rich {
            safe.bounded(self.style.columns)
        } else {
            safe
        };
        text.push_fixed(fixed!("\n"));
        self.terminal.stderr(&text);
    }
}
