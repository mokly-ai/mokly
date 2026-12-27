//! The implementation tags of Mokly's crates, such as
//! `[mokly-catalogue/config-missing] `, that a terminal line leaves out. The
//! tags are for display only: classification uses the enum variants.
//!
//! The rule finds each `[mokly-` and removes it through the first `] ` after
//! it. When no `] ` follows, it keeps the rest of the text. A line that printed
//! a producer's sentence without the rule leaves out only the crate tag at the
//! start of the producer's text, so each value keeps its bytes. The text that
//! a line leaves out stays in place as text that does not print, so the
//! redactor still matches a secret that spans it.

use std::ops::Range;

use mokly_model::escaped_input::EscapedInput;
use mokly_model::message_text::{MessagePart, MessageText};

/// The byte ranges of `text` that the rule keeps, in order.
pub(crate) fn kept(text: &str) -> Vec<Range<usize>> {
    let mut kept = Vec::new();
    let mut start = 0;
    while let Some(found) = text[start..].find("[mokly-") {
        let tag = start + found;
        kept.push(start..tag);
        let Some(end) = text[tag..].find("] ") else {
            kept.push(tag..text.len());
            return kept;
        };
        start = tag + end + 2;
    }
    kept.push(start..text.len());
    kept
}

/// The text without implementation tags. The rule reads the printed text of
/// `text` and cuts whole characters of its parts. Each piece that it cuts
/// stays as a part that does not print. A fixed part that the rule keeps whole
/// stays fixed, and a fixed part that it cuts whole does not print, so a whole
/// crate tag goes and Mokly's words beside it stay fixed. The rule can also
/// cut a fixed part. Then each piece of it is input, because only a whole
/// literal is fixed text. Each piece of an escaped value keeps its escape.
pub(crate) fn without_prefixes(text: &MessageText) -> MessageText {
    let kept = kept(&text.joined());
    let mut result = MessageText::new();
    let mut position = 0;
    for part in text.parts() {
        let pieces = pieces(part, &kept, &mut position);
        match part {
            MessagePart::LeftOut(_) => result.push_left_out(part.clone()),
            MessagePart::Fixed(words) if pieces.iter().all(|(_, keep)| *keep) => {
                result.push_fixed(*words);
            }
            MessagePart::Fixed(_) if pieces.iter().all(|(_, keep)| !keep) => {
                result.push_left_out(part.clone());
            }
            _ => {
                for (piece, keep) in pieces {
                    match (part, keep) {
                        (MessagePart::Escaped(input), true) => {
                            result.push_escaped_input(piece, input.escape());
                        }
                        (MessagePart::Escaped(input), false) => {
                            let piece = EscapedInput::new(piece, input.escape());
                            result.push_left_out(MessagePart::Escaped(Box::new(piece)));
                        }
                        (MessagePart::InputLines(_), true) => result.push_input_lines(piece),
                        (_, true) => result.push_input(piece),
                        (_, false) => result.push_left_out(MessagePart::Input(piece.into())),
                    }
                }
            }
        }
    }
    result
}

/// The `Display` text of another error without implementation tags, as input
/// that can hold several lines: what the rule keeps prints, and what it cuts is
/// input that does not print.
pub(crate) fn untagged(text: &str) -> MessageText {
    without_prefixes(&MessageText::new().input_lines(text))
}

/// Split the text of a part into the pieces that the rule keeps or cuts, in
/// order. `position` is the place of the part in the printed text, and it
/// moves past the part. Each character counts with the length of its printed
/// form. No escape writes `[` or `]` for another character, and the only space
/// that an escape writes is the whole form of one character, so each place
/// where the rule cuts falls between two characters.
fn pieces<'a>(
    part: &'a MessagePart,
    kept: &[Range<usize>],
    position: &mut usize,
) -> Vec<(&'a str, bool)> {
    let text = part.text();
    let mut pieces = Vec::new();
    let mut start = 0;
    let mut current = None;
    let mut form = String::new();
    for (offset, character) in text.char_indices() {
        let keep = is_kept(kept, *position);
        if let Some(last) = current
            && last != keep
        {
            pieces.push((&text[start..offset], last));
            start = offset;
        }
        current = Some(keep);
        *position += printed_length(part, character, &mut form);
    }
    if let Some(last) = current {
        pieces.push((&text[start..], last));
    }
    pieces
}

/// Return the length in bytes of the printed form of one character of the
/// part: its escaped form for an escaped value, nothing for a part that does
/// not print, and the character itself for each other part.
fn printed_length(part: &MessagePart, character: char, form: &mut String) -> usize {
    match part {
        MessagePart::Escaped(input) => {
            form.clear();
            input.escape().write(character, form);
            form.len()
        }
        MessagePart::LeftOut(_) => 0,
        _ => character.len_utf8(),
    }
}

/// Return true when the rule keeps the printed byte at `position`. The kept
/// ranges are in order and apart.
fn is_kept(kept: &[Range<usize>], position: usize) -> bool {
    let index = kept.partition_point(|range| range.end <= position);
    kept.get(index).is_some_and(|range| range.start <= position)
}

/// The text with its first part left out when that part is one whole crate
/// tag, such as `[mokly-catalogue/config-missing] `. The tag stays in place as
/// a fixed part that does not print, so the redactor still matches a secret
/// that starts in it. Each other part keeps its kind and its bytes, so a value
/// that holds a tag prints unchanged.
pub(crate) fn without_leading_tag(text: &MessageText) -> MessageText {
    let mut result = MessageText::new();
    for (index, part) in text.parts().iter().enumerate() {
        match part {
            MessagePart::Fixed(tag) if index == 0 && whole_tag(tag.as_str()) => {
                result.push_left_out(part.clone());
            }
            MessagePart::Fixed(words) => result.push_fixed(*words),
            MessagePart::Input(value) => result.push_input(value),
            MessagePart::InputLines(value) => result.push_input_lines(value),
            MessagePart::Escaped(input) => {
                result.push_escaped_input(input.value(), input.escape());
            }
            MessagePart::LeftOut(_) => result.push_left_out(part.clone()),
        }
    }
    result
}

/// Whether `text` is one whole crate tag: it starts with `[mokly-`, ends with
/// `] `, and holds no other `]`.
fn whole_tag(text: &str) -> bool {
    text.starts_with("[mokly-") && text.ends_with("] ") && text.matches(']').count() == 1
}

#[cfg(test)]
#[path = "_tests_/tag_prefixes_tests.rs"]
mod tag_prefixes_tests;
