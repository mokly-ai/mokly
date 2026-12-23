//! Shared secret matching for literal and percent-encoded text.

use std::fmt;
use std::mem;
use std::ops::Range;

use url::Url;

use crate::jumps::{Jump, Links};

/// Credential value retained in memory without exposing it in diagnostics.
#[derive(Clone, Default, Eq, PartialEq)]
pub struct Secret(String);

impl Secret {
    /// Store a credential value exactly as supplied, before validation.
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    /// Expose the value only to validation, matching, and the HTTP header.
    pub fn expose(&self) -> &str {
        &self.0
    }

    /// Return true when the supplied credential has no characters.
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }
}

impl fmt::Debug for Secret {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Secret([redacted])")
    }
}

/// Matches a secret in literal text and percent-encoded bytes.
#[derive(Clone, Debug)]
pub struct SecretMatcher {
    secret: Secret,
}

#[cfg(test)]
#[path = "_tests_/redaction_tests.rs"]
mod redaction_tests;

impl SecretMatcher {
    /// Create a matcher for one secret value.
    pub fn new(secret: impl Into<String>) -> Self {
        Self {
            secret: Secret::new(secret),
        }
    }

    /// Return true when text contains the literal or encoded secret.
    pub fn contains(&self, text: &str) -> bool {
        self.matches(text, MatchMode::Exact).next().is_some()
    }

    /// Return true when a URL or its parsed host contains the secret.
    ///
    /// The serialized URL keeps exact matching for paths, queries, fragments,
    /// and user information. The parsed host is checked with ASCII-insensitive
    /// matching because URL parsing normalizes host names independently of the
    /// spelling used in the input URL.
    pub fn contains_url(&self, url: &Url) -> bool {
        self.contains(url.as_str()) || self.contains_url_host(url)
    }

    /// Match a secret in the normalized URL host without regard to ASCII case.
    pub fn contains_url_host(&self, url: &Url) -> bool {
        url.host_str().is_some_and(|host| {
            self.matches(host, MatchMode::AsciiInsensitive)
                .next()
                .is_some()
        })
    }

    /// Return the byte range of every literal or encoded occurrence,
    /// overlapping occurrences included: for each start on a UTF-8 character
    /// boundary, the longest match that ends on a character boundary.
    pub fn occurrences(&self, text: &str) -> Vec<Range<usize>> {
        self.matches(text, MatchMode::Exact).collect()
    }

    /// Return the byte range of every occurrence, as
    /// [`SecretMatcher::occurrences`] does, where a match can also leave out
    /// the text of each jump between two bytes that it reads, inside a `%HH`
    /// escape too. A match never starts or ends with text that it leaves out,
    /// and its range covers the text that it leaves out. Only a match that
    /// reads a byte of `input` counts, so for each start the range is the
    /// longest match that does. The ranges of `input` are in order and apart.
    pub fn occurrences_across(
        &self,
        text: &str,
        jumps: &[Jump],
        input: &[Range<usize>],
    ) -> Vec<Range<usize>> {
        let searched = Searched {
            text,
            links: Links::new(jumps),
            input: Some(input),
            mode: MatchMode::Exact,
        };
        self.matches_in(searched).collect()
    }

    /// Yield, for each start on a UTF-8 character boundary, the longest match
    /// that ends on a character boundary.
    fn matches(&self, text: &str, mode: MatchMode) -> impl Iterator<Item = Range<usize>> {
        self.matches_in(Searched {
            text,
            links: Links::default(),
            input: None,
            mode,
        })
    }

    /// Yield, for each start on a UTF-8 character boundary, the longest match
    /// that counts and ends on a character boundary.
    fn matches_in(&self, searched: Searched<'_>) -> impl Iterator<Item = Range<usize>> {
        let mut ends = Vec::new();
        let mut next = Vec::new();
        (0..searched.text.len()).filter_map(move |start| {
            self.longest_end(&searched, start, &mut ends, &mut next)
                .map(|end| start..end)
        })
    }

    /// Return the end of the longest match at `start` that counts. A `%` in
    /// the text matches a literal `%` and also starts a `%HH` escape, and a
    /// match reads or leaves out the text of a jump, so one start can reach
    /// several ends. `ends` and `next` are buffers that each call reuses.
    fn longest_end(
        &self,
        searched: &Searched<'_>,
        start: usize,
        ends: &mut Vec<Reached>,
        next: &mut Vec<Reached>,
    ) -> Option<usize> {
        let (&first, rest) = self.secret.expose().as_bytes().split_first()?;
        if !searched.text.is_char_boundary(start) {
            return None;
        }
        next.clear();
        searched.read(start, first, searched.input.is_none(), next);
        for &expected in rest {
            if next.is_empty() {
                return None;
            }
            mem::swap(ends, next);
            next.clear();
            for reached in ends.iter() {
                for position in searched.links.after(reached.end) {
                    searched.read(position, expected, reached.counts, next);
                }
            }
            next.sort_unstable();
            next.dedup();
        }
        next.iter()
            .filter(|reached| reached.counts && searched.text.is_char_boundary(reached.end))
            .map(|reached| reached.end)
            .max()
    }
}

/// The end of the bytes that a match has read, and whether the match counts:
/// it read a byte of the input, or the search counts each match.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd)]
struct Reached {
    end: usize,
    counts: bool,
}

/// A text that a matcher searches, and how it reads the text.
struct Searched<'a> {
    text: &'a str,
    links: Links,
    /// The ranges of which a match reads a byte to count, in order and apart.
    /// Without them, each match counts.
    input: Option<&'a [Range<usize>]>,
    mode: MatchMode,
}

impl Searched<'_> {
    /// Add each end that a match reaches when it reads the byte `expected` at
    /// `position`: literally, or as a `%HH` escape.
    fn read(&self, position: usize, expected: u8, counts: bool, next: &mut Vec<Reached>) {
        let Some(byte) = self.byte(position) else {
            return;
        };
        let equal = self.equal(byte, expected);
        if !equal && byte != b'%' {
            return;
        }
        let counts = counts || self.is_input(position);
        if equal {
            next.push(Reached {
                end: position + 1,
                counts,
            });
        }
        if byte != b'%' {
            return;
        }
        for (first, high) in self.digits(position + 1) {
            for (second, low) in self.digits(first + 1) {
                if self.equal(high * 16 + low, expected) {
                    next.push(Reached {
                        end: second + 1,
                        counts: counts || self.is_input(first) || self.is_input(second),
                    });
                }
            }
        }
    }

    /// Yield each hex digit that a match can read after `end`, with its place.
    fn digits(&self, end: usize) -> impl Iterator<Item = (usize, u8)> {
        self.links
            .after(end)
            .into_iter()
            .filter_map(|position| Some((position, hex(self.byte(position)?)?)))
    }

    fn byte(&self, position: usize) -> Option<u8> {
        self.text.as_bytes().get(position).copied()
    }

    /// Return true when the byte at `position` is in the input.
    fn is_input(&self, position: usize) -> bool {
        self.input.is_some_and(|input| {
            let index = input.partition_point(|range| range.end <= position);
            input
                .get(index)
                .is_some_and(|range| range.contains(&position))
        })
    }

    fn equal(&self, actual: u8, expected: u8) -> bool {
        match self.mode {
            MatchMode::Exact => actual == expected,
            MatchMode::AsciiInsensitive => actual.eq_ignore_ascii_case(&expected),
        }
    }
}

#[derive(Clone, Copy)]
enum MatchMode {
    Exact,
    AsciiInsensitive,
}

fn hex(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}
