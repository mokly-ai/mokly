//! Streaming byte redaction that retains possible split-token prefixes.

use std::cmp::Reverse;
use std::mem;

const GITHUB_PREFIX: &[u8] = b"ghs_";
const UPLOAD_PREFIX: &[u8] = b"mkb_";
const UPLOAD_DIGITS: usize = 64;
pub(crate) const REDACTED: &[u8] = b"[redacted]";

/// The raw byte length represented by a replacement at a redacted byte index.
pub(crate) struct Replacement {
    pub(crate) start: usize,
    pub(crate) raw_bytes: usize,
}

#[derive(Default)]
pub(crate) struct Redacted {
    pub(crate) bytes: Vec<u8>,
    pub(crate) replacements: Vec<Replacement>,
}

impl Redacted {
    fn replace(&mut self, raw_bytes: usize) {
        self.replacements.push(Replacement {
            start: self.bytes.len(),
            raw_bytes,
        });
        self.bytes.extend_from_slice(REDACTED);
    }
}

/// Pure redaction state; never formats retained credential or output bytes.
pub(crate) struct Redactor {
    secrets: Vec<Vec<u8>>,
    pending: Vec<u8>,
    hold: usize,
    /// Length of a GitHub token whose end is still pending.
    github_bytes: usize,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Scan {
    Streaming,
    Complete,
    Forced,
}

impl Redactor {
    pub(crate) fn new(tokens: [&str; 2]) -> Self {
        let mut secrets: Vec<_> = tokens
            .into_iter()
            .map(|token| token.as_bytes().to_vec())
            .collect();
        secrets.sort_by_key(|value| Reverse(value.len()));
        let hold = secrets
            .first()
            .map_or(0, |secret| secret.len().saturating_sub(1));
        Self {
            secrets,
            pending: Vec::new(),
            hold,
            github_bytes: 0,
        }
    }

    pub(crate) fn push(&mut self, bytes: &[u8], finished: bool) -> Redacted {
        self.pending.extend_from_slice(bytes);
        self.scan(if finished {
            Scan::Complete
        } else {
            Scan::Streaming
        })
    }

    pub(crate) fn truncate(&mut self) -> Redacted {
        self.scan(Scan::Forced)
    }

    fn scan(&mut self, scan: Scan) -> Redacted {
        let complete = scan == Scan::Complete;
        let safe = match scan {
            Scan::Streaming => self.pending.len().saturating_sub(self.hold),
            Scan::Complete | Scan::Forced => self.pending.len(),
        };
        let mut output = Redacted::default();
        let mut index = 0;
        if self.github_bytes > 0 {
            index = github_length(&self.pending);
            self.github_bytes += index;
            if index < self.pending.len() || complete {
                output.replace(mem::take(&mut self.github_bytes));
            }
        }
        while index < safe {
            let remaining = &self.pending[index..];
            if scan == Scan::Forced
                && self
                    .secrets
                    .iter()
                    .any(|secret| secret.len() > remaining.len() && secret.starts_with(remaining))
            {
                break;
            }
            let exact = self
                .secrets
                .iter()
                .find(|secret| !secret.is_empty() && remaining.starts_with(secret))
                .map_or(0, Vec::len);
            let length = match format_match(remaining, complete) {
                FormatMatch::Length(length) => length.max(exact),
                FormatMatch::Pending => break,
                FormatMatch::OpenGithub if scan == Scan::Forced => break,
                FormatMatch::OpenGithub => {
                    self.github_bytes = remaining.len();
                    index = self.pending.len();
                    break;
                }
            };
            if length > 0 {
                output.replace(length);
                index += length;
            } else {
                output.bytes.push(self.pending[index]);
                index += 1;
            }
        }
        if scan == Scan::Forced {
            self.pending.clear();
            self.github_bytes = 0;
        } else {
            self.pending.drain(..index);
        }
        output
    }
}

enum FormatMatch {
    Length(usize),
    Pending,
    OpenGithub,
}

fn format_match(bytes: &[u8], finished: bool) -> FormatMatch {
    if let Some(tail) = bytes.strip_prefix(GITHUB_PREFIX) {
        let length = github_length(tail);
        if !finished && length == tail.len() {
            return if length == 0 {
                FormatMatch::Pending
            } else {
                FormatMatch::OpenGithub
            };
        }
        if length > 0 {
            return FormatMatch::Length(GITHUB_PREFIX.len() + length);
        }
    }
    if let Some(tail) = bytes.strip_prefix(UPLOAD_PREFIX) {
        let digits = tail
            .iter()
            .take(UPLOAD_DIGITS)
            .take_while(|byte| byte.is_ascii_digit() || matches!(byte, b'a'..=b'f'))
            .count();
        if digits == UPLOAD_DIGITS {
            return FormatMatch::Length(UPLOAD_PREFIX.len() + digits);
        }
        if !finished && digits == tail.len() {
            return FormatMatch::Pending;
        }
    }
    if !finished && (GITHUB_PREFIX.starts_with(bytes) || UPLOAD_PREFIX.starts_with(bytes)) {
        return FormatMatch::Pending;
    }
    FormatMatch::Length(0)
}

fn github_length(bytes: &[u8]) -> usize {
    bytes
        .iter()
        .take_while(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'_' | b'-'))
        .count()
}

#[cfg(test)]
#[path = "_tests_/redact_tests.rs"]
mod redact_tests;
