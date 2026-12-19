//! The redactor, which hides each secret that reaches into the input of a
//! message and escapes the control characters of input.

use std::ops::Range;
use std::sync::RwLock;

use mokly_publish::redaction::SecretMatcher;
use url::Url;

use super::message::{Message, Part};
use super::safe_text::SafeText;
use super::searched::{Span, searched_texts, spans};

/// The text that replaces each hidden range.
const MARKER: &str = "[redacted]";

/// Command secrets, including arguments collected before parsing.
#[derive(Default)]
pub struct Redactor {
    secrets: RwLock<Vec<SecretMatcher>>,
}

impl Clone for Redactor {
    fn clone(&self) -> Self {
        let secrets = self
            .secrets
            .read()
            .unwrap_or_else(|error| error.into_inner());
        Self {
            secrets: RwLock::new(secrets.clone()),
        }
    }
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
        Self {
            secrets: RwLock::new(secrets),
        }
    }

    /// Add a secret supplied by the environment or received after parsing.
    pub fn with_secret(self, value: Option<&str>) -> Self {
        self.with_secrets(value)
    }

    /// Add the secrets read from a credential store or receiver response.
    pub fn with_secrets<'a>(self, values: impl IntoIterator<Item = &'a str>) -> Self {
        self.register_secrets(values);
        self
    }

    /// Protect newly read values in every reporter that shares this redactor.
    pub fn register_secrets<'a>(&self, values: impl IntoIterator<Item = &'a str>) {
        self.secrets
            .write()
            .unwrap_or_else(|error| error.into_inner())
            .extend(
                values
                    .into_iter()
                    .filter(|value| !value.is_empty())
                    .map(SecretMatcher::new),
            );
    }

    /// Check a printable URL's normalized host name for secrets.
    pub fn contains_url_host_secret(&self, url: &Url) -> bool {
        self.secrets
            .read()
            .unwrap_or_else(|error| error.into_inner())
            .iter()
            .any(|secret| secret.contains_url_host(url))
    }

    /// Hide each literal or percent-encoded secret that reaches into an input
    /// part, and escape the control characters of input. The redactor
    /// searches three texts of the message, and hides each occurrence of each
    /// secret in any of them:
    ///
    /// - the held text: the text of every part, the text that does not print
    ///   included, so a secret that spans that text matches. It leaves out
    ///   Mokly's layout, so a secret that the layout splits matches.
    /// - the kept text: the text of the parts that print, layout included, so
    ///   a secret that the text that does not print splits matches.
    /// - the printed text: the kept text with each escaped value in its
    ///   escaped form, so a secret that matches the printed form matches.
    ///
    /// Each occurrence hides the bytes of the held text that it shows, so
    /// fixed and computed text stay unchanged unless a secret also reaches
    /// into input, and a marker is never matched again.
    pub fn redact(&self, message: &Message) -> SafeText {
        let spans = spans(message);
        let hidden = self.hidden(&spans);
        let capacity = spans.last().map_or(0, |span| span.range.end);
        SafeText::redacted(write(&spans, &hidden, capacity))
    }

    /// Return the sorted byte ranges of the held text to hide: each
    /// occurrence of each secret in a searched text that overlaps input, with
    /// overlapping occurrences merged into one range.
    fn hidden(&self, spans: &[Span<'_>]) -> Vec<Range<usize>> {
        let secrets = self
            .secrets
            .read()
            .unwrap_or_else(|error| error.into_inner());
        if secrets.is_empty() {
            return Vec::new();
        }
        let mut found: Vec<Range<usize>> = searched_texts(spans)
            .iter()
            .flat_map(|text| secrets.iter().flat_map(|secret| text.found(secret)))
            .collect();
        found.sort_unstable_by_key(|range| (range.start, range.end));
        merge(found)
    }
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

/// Write the parts with one marker for each hidden range, at the first
/// character of the range that prints. A hidden range that prints no
/// character, such as a secret inside a crate tag that the line leaves out,
/// writes no marker. Each other character is written as its part prints it:
/// fixed and computed text unchanged, input in its escaped form, and text that
/// does not print not at all. Layout prints unless it stands inside a hidden
/// range: layout at the start or the end of a range prints.
fn write(spans: &[Span<'_>], hidden: &[Range<usize>], capacity: usize) -> String {
    let mut output = String::with_capacity(capacity);
    let mut hidden = hidden.iter().peekable();
    let mut resume = 0;
    let mut marker = false;
    for span in spans {
        if let Part::Layout(text) = span.part {
            if span.range.start >= resume {
                output.push_str(text.as_str());
            }
            continue;
        }
        for (offset, character) in span.part.text().char_indices() {
            let position = span.range.start + offset;
            if let Some(range) = hidden.next_if(|range| range.start <= position) {
                marker = true;
                resume = range.end;
            }
            if position >= resume {
                span.part.write(character, &mut output);
            } else if marker && span.part.prints() {
                output.push_str(MARKER);
                marker = false;
            }
        }
    }
    output
}

#[cfg(test)]
#[path = "_tests_/redactor_tests.rs"]
mod redactor_tests;

#[cfg(test)]
#[path = "_tests_/redactor_overlap_tests.rs"]
mod redactor_overlap_tests;
