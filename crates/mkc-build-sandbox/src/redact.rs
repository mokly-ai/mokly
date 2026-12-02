//! Streaming byte redaction that retains possible split-token prefixes.

use std::cmp::Reverse;

/// Pure redaction state; never formats retained credential or output bytes.
pub(crate) struct Redactor {
    secrets: Vec<Vec<u8>>,
    pending: Vec<u8>,
}

impl Redactor {
    pub(crate) fn new(tokens: [&str; 2]) -> Self {
        let mut secrets: Vec<_> = tokens
            .into_iter()
            .filter(|token| !token.is_empty())
            .map(|token| token.as_bytes().to_vec())
            .collect();
        secrets.sort_by_key(|value| Reverse(value.len()));
        Self {
            secrets,
            pending: Vec::new(),
        }
    }

    pub(crate) fn push(&mut self, bytes: &[u8], finished: bool) -> Vec<u8> {
        self.pending.extend_from_slice(bytes);
        let mut output = Vec::new();
        let mut index = 0;
        while index < self.pending.len() {
            let remaining = &self.pending[index..];
            let matched = self.secrets.iter().find(|secret| {
                remaining.starts_with(secret) || (!finished && secret.starts_with(remaining))
            });
            if let Some(secret) = matched {
                if remaining.len() < secret.len() {
                    break;
                }
                output.extend_from_slice(b"[redacted]");
                index += secret.len();
            } else {
                output.push(remaining[0]);
                index += 1;
            }
        }
        self.pending.drain(..index);
        output
    }
}

#[cfg(test)]
#[path = "_tests_/redact_tests.rs"]
mod redact_tests;
