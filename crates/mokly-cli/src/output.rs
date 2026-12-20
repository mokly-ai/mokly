//! Pure reporter selection and the presentation of errors and warnings.
//!
//! Each error and warning line is a [`Message`] that the redactor turns into
//! [`SafeText`] once. Layout after the redactor only removes text or adds
//! fixed text: bounds, colour codes, and line feeds.

use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use crate::codes::Code;
use crate::command_suggestion::CommandText;
use crate::errors::Failure;
use crate::redaction::{Message, Redactor, SafeText};

/// Text presentation used by a terminal reporter.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Mode {
    /// Stable automation output.
    Plain,
    /// Interactive presentation, optionally forced through a pipe.
    Rich,
}

impl Mode {
    /// The prefix of a warning line, with the space before its text:
    /// `[mokly/warning] ` in plain mode and `  ! ` in rich mode.
    pub fn warning_prefix(self) -> Fixed {
        match self {
            Self::Plain => fixed!("[mokly/warning] "),
            Self::Rich => fixed!("  ! "),
        }
    }
}

/// Reporter selected for one invocation.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Reporter {
    /// Write text in the selected style.
    Text(Mode),
    /// Write Serve states as JSON lines and plain text to stderr.
    Json,
}

impl Reporter {
    /// Text formatting remains plain for the Serve JSON reporter.
    pub fn text_mode(self) -> Mode {
        match self {
            Self::Text(mode) => mode,
            Self::Json => Mode::Plain,
        }
    }
}

/// Select one reporter before command work starts.
pub fn select(
    debug_timings: bool,
    output: Option<&str>,
    ci: Option<&str>,
    tty: bool,
    serve: bool,
) -> Reporter {
    let mode = match (debug_timings, output) {
        (true, _) | (_, Some("plain")) => Mode::Plain,
        (_, Some("rich")) => Mode::Rich,
        (_, Some("json")) if serve => return Reporter::Json,
        _ if ci.is_some_and(|ci| !ci.is_empty()) => Mode::Plain,
        _ if tty => Mode::Rich,
        _ => Mode::Plain,
    };
    Reporter::Text(mode)
}

/// Presentation settings read by the binary, independently of mode selection.
#[derive(Clone)]
pub struct Style {
    /// Text presentation mode.
    pub mode: Mode,
    /// Whether the error stream supports colour.
    pub color: bool,
    /// Use ASCII glyphs on an older Windows console.
    pub ascii: bool,
    /// Positive stdout width, or 80 when unavailable.
    pub columns: usize,
}

impl Style {
    /// Render a typed CLI failure without changing its fixed code prefix.
    /// The rich hint of an invalid option value lists the accepted values,
    /// because the width bound can cut the detail line.
    ///
    /// Only the input passes through the redactor: a typed command or option,
    /// and the clap text of a syntax failure, which echoes the raw input. The
    /// fixed text of each failure prints unchanged, so a short secret cannot
    /// change its words.
    pub fn failure(&self, failure: &Failure, redactor: &Redactor) -> SafeText {
        let (code, headline, hint) = Code::CliInvalid.presentation();
        if self.mode == Mode::Plain {
            return plain_line(code, failure.message(), redactor);
        }
        if let Some(choices) = failure.choices() {
            let mut recovery = SafeText::from(fixed!("Use one of: "));
            recovery.push_computed(&choices);
            recovery.push_fixed(fixed!("."));
            let detail = redactor.redact(&failure.detail());
            return self.rich(code, &headline.into(), &recovery, Some(&detail));
        }
        match failure {
            Failure::UnknownCommand {
                candidate,
                suggestion,
            } => {
                let headline = Message::new()
                    .fixed(fixed!("Unknown command \""))
                    .input(candidate)
                    .fixed(fixed!("\"."));
                let recovery = command_hint(hint, suggestion.as_ref());
                self.rich(code, &redactor.redact(&headline), &recovery, None)
            }
            Failure::MissingCommand { suggestion, .. } => self.rich(
                code,
                &headline.into(),
                &command_hint(hint, Some(suggestion)),
                Some(&redactor.redact(&failure.message())),
            ),
            Failure::UnknownOption { option } => {
                let headline = Message::new()
                    .fixed(fixed!("Unknown option \""))
                    .input(option)
                    .fixed(fixed!("\"."));
                self.rich(code, &redactor.redact(&headline), &hint.into(), None)
            }
            _ => self.rich(
                code,
                &headline.into(),
                &hint.into(),
                Some(&redactor.redact(&failure.message())),
            ),
        }
    }

    /// Render a typed command category with its message. Fixed and computed
    /// parts print unchanged; input is redacted and its controls are escaped.
    /// An input-lines part or a fixed line feed starts a new detail line.
    pub fn error(&self, code: Code, message: impl Into<Message>, redactor: &Redactor) -> SafeText {
        let fixed_upload = matches!(code, Code::UploadCancelled | Code::UploadTransport);
        let (code, headline, hint) = code.presentation();
        let message = if fixed_upload {
            Message::new()
                .fixed(headline)
                .fixed(fixed!(" "))
                .fixed(hint)
        } else {
            message.into()
        };
        if self.mode == Mode::Plain {
            return plain_line(code, message, redactor);
        }
        let message = redactor.redact(&message);
        let detail = message
            .strip_prefix(headline.as_str())
            .unwrap_or(message)
            .trim();
        let detail = detail.strip_suffix(hint.as_str()).unwrap_or(detail).trim();
        let detail = (!fixed_upload && !detail.is_empty()).then_some(detail);
        self.rich(code, &headline.into(), &hint.into(), detail.as_ref())
    }

    /// Keep a case-specific recovery in the plain line or the single rich hint.
    pub fn error_with_recovery(
        &self,
        code: Code,
        message: impl Into<Message>,
        recovery: impl Into<Message>,
        redactor: &Redactor,
    ) -> SafeText {
        let (code, headline, _) = code.presentation();
        if self.mode == Mode::Plain {
            let message = message.into().fixed(fixed!(" ")).append(recovery.into());
            return plain_line(code, message, redactor);
        }
        let message = redactor.redact(&message.into());
        let recovery = redactor.redact(&recovery.into());
        self.rich(code, &headline.into(), &recovery, Some(&message))
    }

    fn rich(
        &self,
        code: Fixed,
        headline: &SafeText,
        hint: &SafeText,
        detail: Option<&SafeText>,
    ) -> SafeText {
        let mut first = SafeText::from(if self.ascii {
            fixed!("x ")
        } else {
            fixed!("✖ ")
        });
        first.push(headline);
        first.push_fixed(if self.color {
            fixed!("  \x1b[2m[mokly/")
        } else {
            fixed!("  [mokly/")
        });
        first.push_fixed(code);
        first.push_fixed(if self.color {
            fixed!("]\x1b[0m")
        } else {
            fixed!("]")
        });
        let mut lines = vec![first];
        if let Some(detail) = detail {
            lines.extend(
                detail
                    .split_line_feeds()
                    .iter()
                    .map(|line| SafeText::from(fixed!("  ")) + line),
            );
        }
        let mut output: SafeText = lines
            .iter()
            .map(|line| line.bounded(self.columns) + &SafeText::from(fixed!("\n")))
            .collect();
        output.push_fixed(fixed!("  "));
        output.push(hint);
        output.push_fixed(fixed!("\n"));
        output
    }
}

fn command_hint(default: Fixed, suggestion: Option<&CommandText>) -> SafeText {
    let Some(command) = suggestion else {
        return default.into();
    };
    let mut hint = SafeText::from(fixed!("Run `"));
    hint.push_computed(command);
    hint.push_fixed(fixed!("`."));
    hint
}

/// The plain line of an error: the code prefix, the message, and a line feed.
/// The redactor sees the prefix too, so a secret that starts in it is hidden.
fn plain_line(code: Fixed, message: Message, redactor: &Redactor) -> SafeText {
    let line = Message::new()
        .fixed(fixed!("[mokly/"))
        .fixed(code)
        .fixed(fixed!("] "))
        .append(message)
        .fixed(fixed!("\n"));
    redactor.redact(&line)
}

/// Format a warning glyph and line while preserving the caller's ANSI truncation order.
/// Changes bounds styled bytes; Serve bounds plain bytes before coloring its glyph.
pub fn warning_line(
    style: &Style,
    message: &Message,
    redactor: &Redactor,
    color_before_limit: bool,
) -> SafeText {
    if style.mode == Mode::Plain {
        let line = Message::new()
            .fixed(fixed!("! "))
            .append(message.clone())
            .fixed(fixed!("\n"));
        return redactor.redact(&line);
    }
    let glyph = if style.color {
        fixed!("\x1b[33m!\x1b[0m")
    } else {
        fixed!("!")
    };
    let mut line = if color_before_limit {
        let line = Message::new()
            .fixed(fixed!("  "))
            .fixed(glyph)
            .fixed(fixed!(" "));
        redactor
            .redact(&line.append(message.clone()))
            .bounded(style.columns)
    } else {
        let line = Message::new().fixed(fixed!("  ! ")).append(message.clone());
        let line = redactor.redact(&line).bounded(style.columns);
        match line.strip_prefix("  !") {
            Some(rest) => {
                let mut colored = SafeText::from(fixed!("  "));
                colored.push_fixed(glyph);
                colored + &rest
            }
            None => line,
        }
    };
    line.push_fixed(fixed!("\n"));
    line
}

#[cfg(test)]
#[path = "_tests_/output_tests.rs"]
mod output_tests;
