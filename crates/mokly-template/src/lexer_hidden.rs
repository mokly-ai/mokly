//! Track bytes that MiniJinja consumes without emitting template data.

use std::ops::Range;

use super::Lexed;

/// The gaps between root tokens hold comments, raw delimiters, and trimmed whitespace.
pub(super) fn blank_hidden(lexed: &mut Lexed<'_>, gap: Range<usize>) {
    lexed.dropped.push(gap.clone());
    let source = lexed.source;
    let mut start = gap.start;
    while let Some((relative, close)) = hidden_tag(&source[start..gap.end]) {
        let tag = start + relative;
        let content = tag + 2;
        let Some(end) = source[content..gap.end].find(close) else {
            break;
        };
        start = content + end + close.len();
        if close == "%}" {
            match statement_name(&source[content..content + end]) {
                "raw" => lexed.raw_start = Some(start),
                "endraw" => {
                    if let Some(open) = lexed.raw_start.take() {
                        lexed.raw.push(open..tag);
                    }
                }
                _ => {}
            }
        }
        blank(&mut lexed.blanked, source, tag..start);
    }
}

fn hidden_tag(text: &str) -> Option<(usize, &'static str)> {
    text.as_bytes()
        .windows(2)
        .enumerate()
        .find_map(|(index, pair)| match pair {
            b"{#" => Some((index, "#}")),
            b"{%" => Some((index, "%}")),
            _ => None,
        })
}

/// A complete raw block produces a data token before the lexer goes on to the next tag.
pub(super) fn unclosed_hidden_tag(source: &str, mut cursor: usize) -> Option<usize> {
    while let Some((relative, close)) = hidden_tag(&source[cursor..]) {
        let start = cursor + relative;
        let content = start + 2;
        let Some(end) = source[content..].find(close) else {
            return Some(start);
        };
        if close == "%}" && statement_name(&source[content..content + end]) == "raw" {
            return Some(start);
        }
        cursor = content + end + close.len();
    }
    None
}

fn statement_name(text: &str) -> &str {
    text.trim_matches(|ch: char| ch.is_ascii_whitespace() || matches!(ch, '-' | '+'))
}

pub(super) fn blank(blanked: &mut String, source: &str, range: Range<usize>) {
    let spaces: String = source[range.clone()]
        .bytes()
        .map(|byte| {
            if matches!(byte, b'\r' | b'\n') {
                char::from(byte)
            } else {
                ' '
            }
        })
        .collect();
    blanked.replace_range(range, &spaces);
}
