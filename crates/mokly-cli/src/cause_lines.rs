//! The detail lines of one cause of the `MOKLY_DIAGNOSTIC=1` cause chain.
//!
//! A line holds the text of the cause without implementation tags: the fixed
//! words and the values of an error with typed parts, or the `Display` text of
//! another error, as input. The text that the tag rule cuts stays in the line
//! that holds it, as text that does not print, so the redactor still matches a
//! secret that spans it. The text between the last line and the nested cause
//! stays beside the lines, so the redactor also matches a secret that spans
//! that text.

use std::mem;

use mokly_model::escaped_input::EscapedInput;
use mokly_model::message_text::{MessagePart, MessageText};

use crate::redaction::LineFeeds;
use crate::tag_prefixes::{untagged, without_prefixes};

/// The text of one cause, as the cause chain prints it.
#[derive(Debug)]
pub struct CauseText {
    /// The detail lines: the `Display` text of the cause without
    /// implementation tags, without the text of its nested cause at the end
    /// and each `:` and space before that text, split as `str::lines` splits
    /// the printed text.
    pub lines: Vec<MessageText>,
    /// The text after the last line that the chain cuts: the input before the
    /// text of the nested cause, such as `: `, and tag text as text that does
    /// not print. Without lines, it is the whole cut text of the cause.
    pub cut: MessageText,
    /// Whether the text of the nested cause follows the cut text.
    pub nested: bool,
}

/// Split the `Display` text of a cause without typed parts into its detail
/// lines and the text that the chain cuts after them, as
/// [`typed_cause_lines`] does. Each line feed ends a line, because nothing
/// tells the line feeds of a value apart.
pub fn cause_lines(cause: &str, nested: Option<&str>) -> CauseText {
    typed_cause_lines(&MessageText::new().input(cause), LineFeeds::Keep, nested)
}

/// Split the text of a cause into its detail lines and the text that the
/// chain cuts after them.
///
/// A line feed of a fixed part ends a line. A line feed of an input value ends
/// a line for [`LineFeeds::Keep`], and stays in its line for
/// [`LineFeeds::Escape`], so the redactor escapes it.
///
/// Tag text stays in the line between whose printed text it stands. Tag text
/// right after a line feed goes to the next line, and a carriage return that
/// `str::lines` drops does not print. A last line that prints no text is no
/// line. Its text, after the line feed before it, goes to the cut text when
/// the text of the nested cause follows, and otherwise joins the line before
/// it as text that does not print.
pub fn typed_cause_lines(cause: &MessageText, feeds: LineFeeds, nested: Option<&str>) -> CauseText {
    let text = without_prefixes(cause);
    let printed = text.joined();
    let nested = nested.map(|nested| untagged(nested).joined());
    let before = nested
        .as_deref()
        .and_then(|nested| printed.strip_suffix(nested));
    let kept = before.unwrap_or(&printed);
    let detail = kept.trim_end_matches([':', ' ']);
    split_lines(&text, feeds, detail.len(), kept.len(), before.is_some())
}

/// Split the first `length` printed bytes of the text into lines, and keep the
/// text from there up to the printed byte `end` as cut text. Text that does
/// not print after the last byte of the lines stays in the last line, up to
/// the next byte that prints.
fn split_lines(
    text: &MessageText,
    feeds: LineFeeds,
    length: usize,
    end: usize,
    nested: bool,
) -> CauseText {
    let mut lines = Vec::new();
    let mut line = Vec::new();
    let mut cut = Vec::new();
    let mut position = 0;
    for part in text.parts() {
        if part.is_left_out() {
            let parts = if cut.is_empty() { &mut line } else { &mut cut };
            parts.push(part.clone());
            continue;
        }
        let printed = part.printed().len();
        let (kept, rest) = split_at(part, length.saturating_sub(position));
        let (before, after) = split_at(&rest, end.saturating_sub(position.max(length)));
        let value = matches!(part, MessagePart::Input(_));
        match (&kept, feeds) {
            (MessagePart::Fixed(words), _) => {
                let mut pieces = words.split_line_feeds().map(MessagePart::Fixed);
                line.extend(pieces.next());
                for piece in pieces {
                    lines.push(text_of(mem::take(&mut line)));
                    line.push(piece);
                }
            }
            (MessagePart::Input(text), feeds) if !value || feeds == LineFeeds::Keep => {
                let mut pieces = text
                    .split('\n')
                    .map(|piece| MessagePart::Input(piece.into()));
                line.extend(pieces.next());
                for piece in pieces {
                    lines.push(text_of(ended(mem::take(&mut line))));
                    line.push(piece);
                }
            }
            _ => line.push(kept),
        }
        if !before.text().is_empty() {
            cut.push(before);
        }
        if !after.text().is_empty() {
            break;
        }
        position += printed;
    }
    line.retain(|part| !part.text().is_empty());
    if line.iter().any(|part| !part.is_left_out()) {
        lines.push(text_of(line));
    } else {
        if !lines.is_empty() {
            line.insert(0, MessagePart::Input("\n".to_owned()));
        }
        match lines.last_mut() {
            Some(last) if !nested => {
                for part in line {
                    last.push_left_out(part);
                }
            }
            _ => {
                line.append(&mut cut);
                cut = line;
            }
        }
    }
    CauseText {
        lines,
        cut: text_of(cut),
        nested,
    }
}

/// Split a part that prints after `length` bytes of its printed text. A part
/// that stays whole keeps its kind. Each piece of a fixed part is input,
/// because only a whole literal is fixed text, and each piece of an escaped
/// value keeps its escape.
fn split_at(part: &MessagePart, length: usize) -> (MessagePart, MessagePart) {
    let empty = || MessagePart::Input(String::new());
    if length == 0 {
        return (empty(), part.clone());
    }
    if length >= part.printed().len() {
        return (part.clone(), empty());
    }
    let MessagePart::Escaped(input) = part else {
        let (before, after) = part.text().split_at(length);
        return (
            MessagePart::Input(before.to_owned()),
            MessagePart::Input(after.to_owned()),
        );
    };
    let mut form = String::new();
    let place = input
        .value()
        .char_indices()
        .find_map(|(offset, character)| {
            input.escape().write(character, &mut form);
            (form.len() > length).then_some(offset)
        });
    let (before, after) = input.value().split_at(place.unwrap_or(input.value().len()));
    let piece = |text| MessagePart::Escaped(Box::new(EscapedInput::new(text, input.escape())));
    (piece(before), piece(after))
}

/// A line that a line feed of input ends: a carriage return at the end of its
/// printed text does not print, as `str::lines` drops it.
fn ended(mut line: Vec<MessagePart>) -> Vec<MessagePart> {
    if let Some(index) = line
        .iter()
        .rposition(|part| !part.is_left_out() && !part.text().is_empty())
        && let MessagePart::Input(text) = &mut line[index]
        && text.ends_with('\r')
    {
        text.pop();
        let end = MessagePart::Input("\r".to_owned());
        line.insert(index + 1, MessagePart::LeftOut(Box::new(end)));
    }
    line
}

/// The text of a line. Empty parts leave no part.
fn text_of(line: Vec<MessagePart>) -> MessageText {
    let mut text = MessageText::new();
    for part in line.into_iter().filter(|part| !part.text().is_empty()) {
        match part {
            MessagePart::Fixed(words) => text.push_fixed(words),
            MessagePart::Input(value) => text.push_input(value),
            MessagePart::Escaped(input) => text.push_escaped_input(input.value(), input.escape()),
            MessagePart::LeftOut(part) => text.push_left_out(*part),
        }
    }
    text
}

#[cfg(test)]
#[path = "_tests_/cause_lines_tests.rs"]
mod cause_lines_tests;
