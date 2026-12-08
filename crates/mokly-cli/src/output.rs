//! Pure reporter selection, error presentation and terminal-width bounds.
//!
//! Each error and warning line is a [`Message`] that the redactor turns into
//! [`SafeText`] once. Layout after the redactor only removes text or adds
//! fixed text: bounds, colour codes, and line feeds.

use unicode_width::UnicodeWidthChar;

use crate::codes::Code;
use crate::command_suggestion::closest_command;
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
        match failure {
            Failure::UnknownCommand { candidate } => {
                let headline = Message::new()
                    .fixed("Unknown command \"")
                    .input(candidate)
                    .fixed("\".");
                let hint = closest_command(candidate).map_or_else(
                    || SafeText::from(hint),
                    |command| {
                        let mut hint = SafeText::from("Run `mokly ");
                        hint.push_fixed(command);
                        hint.push_fixed("`.");
                        hint
                    },
                );
                self.rich(code, &redactor.redact(&headline), &hint, None)
            }
            Failure::UnknownOption { option } => {
                let headline = Message::new()
                    .fixed("Unknown option \"")
                    .input(option)
                    .fixed("\".");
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
            Message::new().fixed(headline).fixed(" ").fixed(hint)
        } else {
            message.into()
        };
        if self.mode == Mode::Plain {
            return plain_line(code, message, redactor);
        }
        let message = redactor.redact(&message);
        let detail = message.strip_prefix(headline).unwrap_or(message).trim();
        let detail = detail.strip_suffix(hint).unwrap_or(detail).trim();
        let detail = (!fixed_upload && !detail.is_empty()).then_some(detail);
        self.rich(code, &headline.into(), &hint.into(), detail.as_ref())
    }

    /// Keep a case-specific recovery in the plain line or the single rich hint.
    pub(crate) fn error_with_recovery(
        &self,
        code: Code,
        message: impl Into<Message>,
        recovery: impl Into<Message>,
        redactor: &Redactor,
    ) -> SafeText {
        let (code, headline, _) = code.presentation();
        if self.mode == Mode::Plain {
            let message = message.into().fixed(" ").append(recovery.into());
            return plain_line(code, message, redactor);
        }
        let message = redactor.redact(&message.into());
        let recovery = redactor.redact(&recovery.into());
        self.rich(code, &headline.into(), &recovery, Some(&message))
    }

    fn rich(
        &self,
        code: &'static str,
        headline: &SafeText,
        hint: &SafeText,
        detail: Option<&SafeText>,
    ) -> SafeText {
        let mut first = SafeText::from(if self.ascii { "x " } else { "✖ " });
        first.push(headline);
        first.push_fixed(if self.color {
            "  \x1b[2m[mokly/"
        } else {
            "  [mokly/"
        });
        first.push_fixed(code);
        first.push_fixed(if self.color { "]\x1b[0m" } else { "]" });
        let mut lines = vec![first];
        if let Some(detail) = detail {
            lines.extend(
                detail
                    .split_line_feeds()
                    .iter()
                    .map(|line| SafeText::from("  ") + line),
            );
        }
        let mut output: SafeText = lines
            .iter()
            .map(|line| line.bounded(self.columns) + &SafeText::from("\n"))
            .collect();
        output.push_fixed("  ");
        output.push(hint);
        output.push_fixed("\n");
        output
    }
}

/// The plain line of an error: the code prefix, the message, and a line feed.
/// The redactor sees the prefix too, so a secret that starts in it is hidden.
fn plain_line(code: &'static str, message: Message, redactor: &Redactor) -> SafeText {
    let line = Message::new()
        .fixed("[mokly/")
        .fixed(code)
        .fixed("] ")
        .append(message)
        .fixed("\n");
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
            .fixed("! ")
            .append(message.clone())
            .fixed("\n");
        return redactor.redact(&line);
    }
    let glyph = if style.color { "\x1b[33m!\x1b[0m" } else { "!" };
    let mut line = if color_before_limit {
        let line = Message::new().fixed("  ").fixed(glyph).fixed(" ");
        redactor
            .redact(&line.append(message.clone()))
            .bounded(style.columns)
    } else {
        let line = Message::new().fixed("  ! ").append(message.clone());
        let line = redactor.redact(&line).bounded(style.columns);
        match line.strip_prefix("  !") {
            Some(rest) => {
                let mut colored = SafeText::from("  ");
                colored.push_fixed(glyph);
                colored + &rest
            }
            None => line,
        }
    };
    line.push_fixed("\n");
    line
}

/// Truncate by display columns, retaining complete ANSI CSI sequences.
pub fn bounded(text: &str, columns: usize) -> String {
    let columns = if columns > 0 { columns } else { 80 };
    let mut tokens = Vec::new();
    let mut characters = text.chars().peekable();
    let mut width = 0;
    while let Some(character) = characters.next() {
        if character == '\x1b' {
            let mut sequence = String::from(character);
            if characters.next() != Some('[') {
                continue;
            }
            sequence.push('[');
            let mut complete = false;
            for character in characters.by_ref() {
                sequence.push(character);
                if ('@'..='~').contains(&character) {
                    complete = true;
                    break;
                }
            }
            if complete {
                tokens.push((sequence, 0));
            }
        } else {
            let size = character.width().unwrap_or(0);
            width += size;
            tokens.push((character.to_string(), size));
        }
    }
    if width <= columns {
        return tokens.into_iter().map(|(token, _)| token).collect();
    }
    let mut result = String::new();
    let mut kept = 0;
    let mut styled = false;
    for (token, width) in tokens {
        if kept + width > columns - 1 {
            break;
        }
        styled |= token.starts_with('\x1b');
        kept += width;
        result.push_str(&token);
    }
    result.push('…');
    if styled {
        result.push_str("\x1b[0m");
    }
    result
}

#[cfg(test)]
#[path = "_tests_/output_tests.rs"]
mod output_tests;
