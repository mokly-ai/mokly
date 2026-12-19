//! The detail lines of one cause of the `MOKLY_DIAGNOSTIC=1` cause chain.
//!
//! A line holds the `Display` text of the cause without implementation tags,
//! as input. The text that the tag rule cuts stays in the line that holds it,
//! as text that does not print, so the redactor still matches a secret that
//! spans it. Text that does not print after the last line stays at the end of
//! that line, after the line feed before it.

use std::mem;

use mokly_model::message_text::{MessagePart, MessageText};

use crate::tag_prefixes::untagged;

/// The detail lines of a cause: its `Display` text without implementation
/// tags, without the text of its nested cause at the end and each `:` and
/// space before that text, split as `str::lines` splits the printed text.
/// Text that does not print stays in the line between whose printed text it
/// stands. Text that does not print right after a line feed goes to the next
/// line, and a carriage return that `str::lines` drops does not print. A last
/// line that prints no text joins the line before it, with the line feed
/// between them, as text that does not print.
pub fn cause_lines(cause: &str, nested: Option<&str>) -> Vec<MessageText> {
    let text = untagged(cause);
    let printed = text.joined();
    let nested = nested.map(|nested| untagged(nested).joined());
    let detail = nested
        .as_deref()
        .and_then(|nested| printed.strip_suffix(nested))
        .unwrap_or(&printed)
        .trim_end_matches([':', ' ']);
    split_lines(&text, detail.len())
}

/// One line as pieces of text, each with whether it prints.
type Line = Vec<(String, bool)>;

/// Split the first `length` printed bytes of the text at each line feed. A
/// line feed ends its line. The last line is a line of its own only when it
/// prints text. Otherwise its text, after the line feed before it, joins the
/// line before it as text that does not print, so a secret that spans that
/// line feed still matches. Text that does not print after the last of these
/// bytes stays in the last line, up to the next byte that prints.
fn split_lines(text: &MessageText, length: usize) -> Vec<MessageText> {
    let mut lines = Vec::new();
    let mut line = Line::new();
    let mut position = 0;
    'parts: for part in text.parts() {
        if part.is_left_out() {
            line.push((part.text().to_owned(), false));
            continue;
        }
        let mut piece = String::new();
        for character in part.text().chars() {
            if position >= length {
                line.push((piece, true));
                break 'parts;
            }
            position += character.len_utf8();
            if character == '\n' {
                line.push((mem::take(&mut piece), true));
                lines.push(ended(mem::take(&mut line)));
            } else {
                piece.push(character);
            }
        }
        line.push((piece, true));
    }
    if line
        .iter()
        .any(|(piece, prints)| *prints && !piece.is_empty())
    {
        lines.push(text_of(line));
    } else if let Some(last) = lines.last_mut()
        && line.iter().any(|(piece, _)| !piece.is_empty())
    {
        last.push_left_out(MessagePart::Input("\n".to_owned()));
        for (piece, _) in line.into_iter().filter(|(piece, _)| !piece.is_empty()) {
            last.push_left_out(MessagePart::Input(piece));
        }
    }
    lines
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
