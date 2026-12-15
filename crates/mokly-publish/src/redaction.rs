//! Shared secret matching for literal and percent-encoded text.

use std::fmt;
use std::mem;
use std::ops::Range;

use url::Url;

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

    /// Yield, for each start on a UTF-8 character boundary, the longest match
    /// that ends on a character boundary.
    fn matches(&self, text: &str, mode: MatchMode) -> impl Iterator<Item = Range<usize>> {
        let mut ends = Vec::new();
        let mut next = Vec::new();
        (0..text.len()).filter_map(move |start| {
            self.longest_end(text, start, mode, &mut ends, &mut next)
                .map(|end| start..end)
        })
    }

    /// Return the end of the longest match at `start`. A `%` in the text
    /// matches a literal `%` and also starts a `%HH` escape, so one start can
    /// reach several ends. `ends` and `next` are buffers that each call reuses.
    fn longest_end(
        &self,
        text: &str,
        start: usize,
        mode: MatchMode,
        ends: &mut Vec<usize>,
        next: &mut Vec<usize>,
    ) -> Option<usize> {
        if self.secret.is_empty() || !text.is_char_boundary(start) {
            return None;
        }
        let input = text.as_bytes();
        ends.clear();
        ends.push(start);
        for &expected in self.secret.expose().as_bytes() {
            next.clear();
            for &cursor in ends.iter() {
                let Some(&byte) = input.get(cursor) else {
                    continue;
                };
                if equal(byte, expected, mode) {
                    next.push(cursor + 1);
                }
                if byte == b'%' {
                    let Some(decoded) = input.get(cursor + 1..cursor + 3).and_then(hex_pair) else {
                        continue;
                    };
                    if equal(decoded, expected, mode) {
                        next.push(cursor + 3);
                    }
                }
            }
            next.sort_unstable();
            next.dedup();
            if next.is_empty() {
                return None;
            }
            mem::swap(ends, next);
        }
        ends.iter()
            .rev()
            .copied()
            .find(|&end| text.is_char_boundary(end))
    }
}

#[derive(Clone, Copy)]
enum MatchMode {
    Exact,
    AsciiInsensitive,
}

fn equal(actual: u8, expected: u8, mode: MatchMode) -> bool {
    match mode {
        MatchMode::Exact => actual == expected,
        MatchMode::AsciiInsensitive => actual.eq_ignore_ascii_case(&expected),
    }
}

fn hex_pair(bytes: &[u8]) -> Option<u8> {
    if bytes.len() != 2 {
        return None;
    }
    Some(hex(bytes[0])? * 16 + hex(bytes[1])?)
}

fn hex(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}
