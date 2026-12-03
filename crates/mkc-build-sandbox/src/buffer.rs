//! Pure chunk cutting and incremental plain CLI error-code parsing.

use std::collections::VecDeque;

use mkc_build_interface::cli_code::MoklyCliCode;
use mkc_build_interface::log::MAX_CHUNK_BYTES;

use crate::redact::{REDACTED, Redacted, Redactor, Replacement};

/// The redacted chunk and the number of raw bytes that it covers.
pub(crate) struct OutputChunk {
    pub(crate) bytes: Vec<u8>,
    pub(crate) raw_bytes: usize,
}

/// Per-stream redaction and coalescing state.
pub(crate) struct OutputBuffer {
    redactor: Redactor,
    ready: Vec<u8>,
    cut_bytes: usize,
    replacements: VecDeque<Replacement>,
}

impl OutputBuffer {
    pub(crate) fn new(tokens: [&str; 2]) -> Self {
        Self {
            redactor: Redactor::new(tokens),
            ready: Vec::new(),
            cut_bytes: 0,
            replacements: VecDeque::new(),
        }
    }

    pub(crate) fn push(&mut self, bytes: &[u8], finished: bool) {
        let redacted = self.redactor.push(bytes, finished);
        self.stage(redacted);
    }

    pub(crate) fn truncate(&mut self) {
        let redacted = self.redactor.truncate();
        self.stage(redacted);
    }

    fn stage(&mut self, redacted: Redacted) {
        let offset = self.cut_bytes + self.ready.len();
        self.replacements
            .extend(
                redacted
                    .replacements
                    .into_iter()
                    .map(|replacement| Replacement {
                        start: offset + replacement.start,
                        raw_bytes: replacement.raw_bytes,
                    }),
            );
        self.ready.extend(redacted.bytes);
    }

    pub(crate) fn cut(&mut self, timer: bool, finished: bool) -> Vec<OutputChunk> {
        let mut chunks = Vec::new();
        let mut consumed = 0;
        while consumed < self.ready.len() {
            let ready = &self.ready[consumed..];
            let limit = ready.len().min(MAX_CHUNK_BYTES);
            let due = timer && chunks.is_empty();
            if !due && !finished && ready.len() < MAX_CHUNK_BYTES {
                break;
            }
            let newline = ready[..limit]
                .iter()
                .rposition(|byte| *byte == b'\n')
                .map(|index| index + 1);
            let cut = newline.unwrap_or_else(|| boundary(ready, limit, finished));
            let (cut, raw_bytes) = self.count_raw_bytes(cut);
            if cut == 0 {
                break;
            }
            chunks.push(OutputChunk {
                bytes: self.ready[consumed..consumed + cut].to_vec(),
                raw_bytes,
            });
            consumed += cut;
            self.cut_bytes += cut;
        }
        self.ready.drain(..consumed);
        chunks
    }

    /// Move a cut before a split replacement so every range can resume redaction.
    fn count_raw_bytes(&mut self, mut cut: usize) -> (usize, usize) {
        let mut raw_bytes = cut;
        while let Some(replacement) = self.replacements.front() {
            let start = replacement.start - self.cut_bytes;
            if start >= cut {
                break;
            }
            if start + REDACTED.len() > cut {
                raw_bytes -= cut - start;
                cut = start;
                break;
            }
            raw_bytes += replacement.raw_bytes;
            raw_bytes -= REDACTED.len();
            self.replacements.pop_front();
        }
        (cut, raw_bytes)
    }
}

/// Move back at most three bytes only for a valid sequence spanning the cut.
/// Invalid bytes and a finished incomplete suffix always drain at the limit.
fn boundary(bytes: &[u8], limit: usize, finished: bool) -> usize {
    if finished && limit == bytes.len() {
        return limit;
    }
    for start in limit.saturating_sub(3)..limit {
        let width = match bytes[start] {
            0xc2..=0xdf => 2,
            0xe0..=0xef => 3,
            0xf0..=0xf4 => 4,
            _ => continue,
        };
        if start + width <= limit {
            continue;
        }
        let sequence = &bytes[start..bytes.len().min(start + width)];
        match str::from_utf8(sequence) {
            Ok(_) => return start,
            Err(error) if error.valid_up_to() == 0 && error.error_len().is_none() => {
                return start;
            }
            Err(_) => {}
        }
    }
    limit
}

/// Retains only the leading error-code grammar, never an unbounded stderr line.
#[derive(Default)]
pub(crate) struct CliError {
    prefix: Vec<u8>,
    pub(crate) last: Option<MoklyCliCode>,
}

impl CliError {
    pub(crate) fn push(&mut self, bytes: &[u8]) {
        for byte in bytes {
            if *byte == b'\n' {
                self.finish_line();
                self.prefix.clear();
            } else if self.prefix.len() < 256 {
                self.prefix.push(*byte);
            }
        }
    }

    pub(crate) fn finish_line(&mut self) {
        if let Some(code) = code(&self.prefix) {
            self.last = Some(code);
        }
    }
}

fn code(line: &[u8]) -> Option<MoklyCliCode> {
    let line = str::from_utf8(line).ok()?;
    let (code, _) = line.strip_prefix("[mokly/")?.split_once("] ")?;
    if code.is_empty()
        || !code
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
    {
        return None;
    }
    Some(MoklyCliCode::parse(code))
}

#[cfg(test)]
#[path = "_tests_/buffer_tests.rs"]
mod buffer_tests;
