//! Safe display text shared by build checks and build log readers.

use std::collections::VecDeque;
use std::iter::Peekable;
use std::mem;
use std::str::Chars;

use mkc_store_interface::build_state::BuildStream;

const TAIL_LINES: usize = 50;

/// Decode one chunk, strip terminal escapes and controls, and keep redraws.
pub fn normalize(bytes: &[u8]) -> String {
    let decoded = String::from_utf8_lossy(bytes);
    let mut chars = decoded.chars().peekable();
    let mut output = String::new();
    while let Some(character) = chars.next() {
        match character {
            '\u{1b}' => skip_escape(&mut chars),
            '\u{9b}' => skip_csi(&mut chars),
            '\n' => {
                if output.ends_with('\r') {
                    output.pop();
                }
                output.push('\n');
            }
            '\r' | '\t' => output.push(character),
            value if !value.is_control() => output.push(value),
            _ => {}
        }
    }
    output
}

/// The newest visible lines of the GitHub check output in sequence order.
/// Each line belongs to one stream.
#[derive(Default)]
pub(crate) struct BuildLogTail {
    lines: VecDeque<String>,
    open: Option<OpenLine>,
}

struct OpenLine {
    stream: BuildStream,
    text: String,
    /// The next text from this stream replaces the line after a carriage return.
    redraw: bool,
}

impl BuildLogTail {
    /// End the open line when a different stream has text, then apply redraws.
    pub(crate) fn push(&mut self, stream: BuildStream, bytes: &[u8]) {
        let text = normalize(bytes);
        if text.is_empty() {
            return;
        }
        if self.open.as_ref().is_some_and(|open| open.stream != stream) {
            self.finish_line();
        }
        for part in text.split_inclusive(['\r', '\n']) {
            let content = part.trim_end_matches(['\r', '\n']);
            if !content.is_empty() {
                let open = self.open.get_or_insert_with(|| OpenLine {
                    stream,
                    text: String::new(),
                    redraw: false,
                });
                if mem::take(&mut open.redraw) {
                    open.text.clear();
                }
                open.text.push_str(content);
            }
            if part.ends_with('\n') {
                self.finish_line();
            } else if part.ends_with('\r')
                && let Some(open) = &mut self.open
            {
                open.redraw = true;
            }
        }
    }

    /// Keep the open line's visible text, including when it waits for a redraw.
    pub(crate) fn into_text(mut self) -> String {
        if self.open.is_some() {
            self.finish_line();
        }
        self.lines.make_contiguous().join("\n")
    }

    fn finish_line(&mut self) {
        if self.lines.len() == TAIL_LINES {
            self.lines.pop_front();
        }
        self.lines
            .push_back(self.open.take().map(|open| open.text).unwrap_or_default());
    }
}

fn skip_escape(chars: &mut Peekable<Chars<'_>>) {
    match chars.next() {
        Some('[') => skip_csi(chars),
        Some(']' | 'P' | 'X' | '^' | '_') => {
            while let Some(character) = chars.next() {
                if character == '\u{7}' || character == '\u{9c}' {
                    break;
                }
                if character == '\u{1b}' && chars.peek() == Some(&'\\') {
                    chars.next();
                    break;
                }
            }
        }
        Some(' '..='/') => {
            for character in chars.by_ref() {
                if ('0'..='~').contains(&character) {
                    break;
                }
            }
        }
        _ => {}
    }
}

fn skip_csi(chars: &mut Peekable<Chars<'_>>) {
    for character in chars.by_ref() {
        if ('@'..='~').contains(&character) {
            break;
        }
    }
}

#[cfg(test)]
#[path = "_tests_/build_log_text_tests.rs"]
mod tests;
