//! The implementation tags of Mokly's crates, such as
//! `[mokly-catalogue/config-missing] `, that a terminal line leaves out. The
//! tags are for display only: classification uses the enum variants.
//!
//! The rule finds each `[mokly-` and removes it through the first `] ` after
//! it. When no `] ` follows, it keeps the rest of the text. A line that printed
//! a producer's sentence without the rule drops only the crate tag at the
//! start of the producer's text, so each value keeps its bytes.

use std::ops::Range;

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

/// The text without implementation tags. Its joined text is the rule applied
/// to the joined text of `text`. A fixed part that the rule keeps whole stays
/// fixed, so a whole crate tag goes and Mokly's words beside it stay fixed.
/// What the rule keeps of an input part is input. The rule can also cut a
/// fixed part. Then the piece that it keeps is input, because only a whole
/// literal is fixed text. The rule reads the raw value of an escaped value,
/// and the piece that it keeps keeps its escape. An escape never writes `[`,
/// `]`, or a space, so the rule cuts the raw value and its escaped form in
/// the same places.
pub(crate) fn without_prefixes(text: &MessageText) -> MessageText {
    let raw: String = text.parts().iter().map(MessagePart::text).collect();
    let kept = kept(&raw);
    let mut result = MessageText::new();
    let mut start = 0;
    for part in text.parts() {
        let end = start + part.text().len();
        let piece: String = kept
            .iter()
            .map(|range| range.start.max(start)..range.end.min(end))
            .filter(|range| range.start < range.end)
            .map(|range| &raw[range])
            .collect();
        match part {
            MessagePart::Fixed(words) if piece.len() == words.as_str().len() => {
                result.push_fixed(*words);
            }
            MessagePart::Escaped(input) if !piece.is_empty() => {
                result.push_escaped_input(piece, input.escape());
            }
            _ if !piece.is_empty() => result.push_input(piece),
            _ => {}
        }
        start = end;
    }
    result
}

/// The text without its first part when that part is one whole crate tag,
/// such as `[mokly-catalogue/config-missing] `. Each other part keeps its kind
/// and its bytes, so a value that holds a tag prints unchanged.
pub(crate) fn without_leading_tag(text: &MessageText) -> MessageText {
    let parts = match text.parts() {
        [MessagePart::Fixed(tag), rest @ ..] if whole_tag(tag.as_str()) => rest,
        parts => parts,
    };
    let mut result = MessageText::new();
    for part in parts {
        match part {
            MessagePart::Fixed(words) => result.push_fixed(*words),
            MessagePart::Input(value) => result.push_input(value),
            MessagePart::Escaped(input) => {
                result.push_escaped_input(input.value(), input.escape());
            }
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
