//! The detail lines of one cause of the `MOKLY_DIAGNOSTIC=1` cause chain.
//!
//! A line holds the `Display` text of the cause without implementation tags,
//! as input. The text that the tag rule cuts stays in the line that holds it,
//! as text that does not print, so the redactor still matches a secret that
//! spans it. The text between the last line and the nested cause stays beside
//! the lines, so the redactor also matches a secret that spans that text.

use std::mem;

use mokly_model::message_text::{MessagePart, MessageText};

use crate::tag_prefixes::untagged;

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

/// Split the text of a cause into its detail lines and the text that the
/// chain cuts after them.
///
/// Tag text stays in the line between whose printed text it stands. Tag text
/// right after a line feed goes to the next line, and a carriage return that
/// `str::lines` drops does not print. A last line that prints no text is no
/// line. Its text, after the line feed before it, goes to the cut text when
/// the text of the nested cause follows, and otherwise joins the line before
/// it as text that does not print.
pub fn cause_lines(cause: &str, nested: Option<&str>) -> CauseText {
    let text = untagged(cause);
    let printed = text.joined();
    let nested = nested.map(|nested| untagged(nested).joined());
    let before = nested
        .as_deref()
        .and_then(|nested| printed.strip_suffix(nested));
    let kept = before.unwrap_or(&printed);
    let detail = kept.trim_end_matches([':', ' ']);
    split_lines(&text, detail.len(), kept.len(), before.is_some())
}

/// One line as pieces of text, each with whether it prints.
type Line = Vec<(String, bool)>;

/// Split the first `length` printed bytes of the text at each line feed, and
/// keep the text from there up to the printed byte `end` as cut text. A line
/// feed ends its line. Text that does not print after the last byte of the
/// lines stays in the last line, up to the next byte that prints.
fn split_lines(text: &MessageText, length: usize, end: usize, nested: bool) -> CauseText {
    let mut lines = Vec::new();
    let mut line = Line::new();
    let mut cut = Line::new();
    let mut position = 0;
    for part in text.parts() {
        let piece = part.text();
        if part.is_left_out() {
            let pieces = if cut.is_empty() { &mut line } else { &mut cut };
            pieces.push((piece.to_owned(), false));
            continue;
        }
        let place = |limit: usize| limit.saturating_sub(position).min(piece.len());
        let (kept, before) = (place(length), place(end));
        let mut pieces = piece[..kept].split('\n');
        line.extend(pieces.next().map(|first| (first.to_owned(), true)));
        for next in pieces {
            lines.push(ended(mem::take(&mut line)));
            line.push((next.to_owned(), true));
        }
        if kept < before {
            cut.push((piece[kept..before].to_owned(), true));
        }
        if before < piece.len() {
            break;
        }
        position += piece.len();
    }
    line.retain(|(piece, _)| !piece.is_empty());
    if line.iter().any(|(_, prints)| *prints) {
        lines.push(text_of(line));
    } else {
        if !lines.is_empty() {
            line.insert(0, ("\n".to_owned(), true));
        }
        match lines.last_mut() {
            Some(last) if !nested => {
                for (piece, _) in line {
                    last.push_left_out(MessagePart::Input(piece));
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

/// A line that a line feed ends: a carriage return at the end of its printed
/// text does not print, as `str::lines` drops it.
fn ended(mut line: Line) -> MessageText {
    if let Some(index) = line
        .iter()
        .rposition(|(piece, prints)| *prints && !piece.is_empty())
        && line[index].0.ends_with('\r')
    {
        line[index].0.pop();
        line.insert(index + 1, ("\r".to_owned(), false));
    }
    text_of(line)
}

/// The text of a line: each piece that prints as input, and each other piece
/// as input that does not print. Empty pieces leave no part.
fn text_of(line: Line) -> MessageText {
    let mut text = MessageText::new();
    for (piece, prints) in line.into_iter().filter(|(piece, _)| !piece.is_empty()) {
        if prints {
            text.push_input(piece);
        } else {
            text.push_left_out(MessagePart::Input(piece));
        }
    }
    text
}

#[cfg(test)]
#[path = "_tests_/cause_lines_tests.rs"]
mod cause_lines_tests;
