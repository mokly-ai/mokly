//! The redactor, which hides each secret that reaches into the input of a
//! message and escapes the control characters of input.

use std::ops::Range;

use mokly_publish::redaction::SecretMatcher;

use super::message::{Message, Part};
use super::safe_text::SafeText;

/// The text that replaces each hidden range.
const MARKER: &str = "[redacted]";

/// Secrets collected before parsing, so rejected arguments are also protected.
#[derive(Clone, Default)]
pub struct Redactor {
    secrets: Vec<SecretMatcher>,
}

/// One part of a message and its byte range in the joined text.
struct Span<'a> {
    part: &'a Part,
    range: Range<usize>,
}

impl Redactor {
    /// Collect environment and argument token values, including malformed options.
    pub fn collect(args: &[String], token: Option<&str>) -> Self {
        let mut secrets = Vec::new();
        if let Some(token) = token.filter(|token| !token.is_empty()) {
            secrets.push(SecretMatcher::new(token));
        }
        for (index, argument) in args.iter().enumerate() {
            let value = match argument.split_once('=') {
                Some(("--token" | "--code", value)) => Some(value),
                _ if matches!(argument.as_str(), "--token" | "--code") => {
                    args.get(index + 1).map(String::as_str)
                }
                _ => None,
            };
            if let Some(value) = value.filter(|value| !value.is_empty()) {
                secrets.push(SecretMatcher::new(value));
            }
        }
        Self { secrets }
    }

    /// Add a secret supplied by the environment or received after parsing.
    pub fn with_secret(mut self, value: Option<&str>) -> Self {
        if let Some(value) = value.filter(|value| !value.is_empty()) {
            self.secrets.push(SecretMatcher::new(value));
        }
        self
    }

    /// Hide each literal or percent-encoded secret that reaches into an input
    /// part, and escape the control characters of input. One pass over the
    /// joined text finds every occurrence of every secret, so fixed and
    /// computed text stay unchanged and a marker is never matched again.
    pub fn redact(&self, message: &Message) -> SafeText {
        let spans = spans(message);
        let text: String = message.parts().iter().map(Part::text).collect();
        let hidden = self.hidden(&text, &spans);
        SafeText::redacted(write(&spans, &hidden, text.len()))
    }

    /// Redact literal and encodeURIComponent forms, then escape unsafe
    /// controls. The whole text is one input part.
    pub fn safe(&self, text: &str) -> String {
        self.redact(&Message::new().input(text)).as_str().to_owned()
    }

    /// Keep structural diagnostic line breaks while escaping each line's
    /// controls. The whole text is one input-lines part.
    pub(crate) fn safe_lines(&self, text: &str) -> String {
        self.redact(&Message::new().input_lines(text))
            .as_str()
            .to_owned()
    }

    /// Return the sorted byte ranges to hide: each occurrence of each secret
    /// that overlaps an input part with text, with overlapping occurrences
    /// merged into one range.
    fn hidden(&self, text: &str, spans: &[Span<'_>]) -> Vec<Range<usize>> {
        let inputs: Vec<&Range<usize>> = spans
            .iter()
            .filter(|span| span.part.is_input() && !span.range.is_empty())
            .map(|span| &span.range)
            .collect();
        let mut found: Vec<Range<usize>> = self
            .secrets
            .iter()
            .flat_map(|secret| secret.occurrences(text))
            .filter(|occurrence| {
                inputs
                    .iter()
                    .any(|input| occurrence.start < input.end && input.start < occurrence.end)
            })
            .collect();
        found.sort_unstable_by_key(|range| (range.start, range.end));
        merge(found)
    }
}

/// Return each part of the message with its byte range in the joined text.
fn spans(message: &Message) -> Vec<Span<'_>> {
    message
        .parts()
        .iter()
        .scan(0, |start, part| {
            let range = *start..*start + part.text().len();
            *start = range.end;
            Some(Span { part, range })
        })
        .collect()
}

/// Merge the sorted ranges that overlap. Ranges that only touch stay apart,
/// so each keeps its own marker.
fn merge(sorted: Vec<Range<usize>>) -> Vec<Range<usize>> {
    let mut merged: Vec<Range<usize>> = Vec::with_capacity(sorted.len());
    for range in sorted {
        match merged.last_mut() {
            Some(last) if range.start < last.end => last.end = last.end.max(range.end),
            _ => merged.push(range),
        }
    }
    merged
}

/// Write the parts with one marker for each hidden range. Fixed and computed
/// text is copied unchanged, and each control character that a part escapes
/// is written as `\u{:04x}`.
fn write(spans: &[Span<'_>], hidden: &[Range<usize>], capacity: usize) -> String {
    let mut output = String::with_capacity(capacity);
    let mut hidden = hidden.iter().peekable();
    let mut resume = 0;
    for span in spans {
        for (offset, character) in span.part.text().char_indices() {
            let position = span.range.start + offset;
            if let Some(range) = hidden.next_if(|range| range.start <= position) {
                output.push_str(MARKER);
                resume = range.end;
            }
            if position < resume {
                continue;
            }
            if span.part.escapes(character) {
                output.push_str(&format!("\\u{:04x}", u32::from(character)));
            } else {
                output.push(character);
            }
        }
    }
    output
}

#[cfg(test)]
#[path = "_tests_/redactor_tests.rs"]
mod redactor_tests;
