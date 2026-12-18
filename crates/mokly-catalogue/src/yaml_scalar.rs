//! Map decoded YAML string offsets back to the authored scalar.

use std::iter::Peekable;
use std::str::CharIndices;

/// Match non-blank characters from the scalar already validated by the YAML parser.
/// Indentation, folding, and chomping change only the blanks between these characters.
/// An offset after the last non-blank character maps to the end of that character in the source.
pub(crate) fn source_offset(
    source: &str,
    origin: (usize, usize),
    decoded: &str,
    offset: usize,
) -> Option<usize> {
    if offset > decoded.len() {
        return None;
    }
    let start = byte_at(source, origin)?;
    let text = source.get(start..)?;
    let style = text.chars().next()?;
    let content = match style {
        '\'' | '"' => 1,
        '|' | '>' => text.find(['\n', '\r'])? + 1,
        _ => 0,
    };
    let content = start + content;
    let text = &source[content..];
    let mut raw = text.char_indices().peekable();
    let mut end = None;
    for (index, character) in decoded
        .char_indices()
        .filter(|(_, character)| !blank(*character))
    {
        let (position, authored) = next_character(&mut raw, style)?;
        if character != authored {
            return None;
        }
        if index >= offset {
            return Some(content + position);
        }
        end = Some(content + raw.peek().map_or(text.len(), |(position, _)| *position));
    }
    end
}

fn byte_at(source: &str, (line, column): (usize, usize)) -> Option<usize> {
    let mut current = (1, 1);
    let mut chars = source.char_indices().peekable();
    while let Some((index, character)) = chars.next() {
        if current == (line, column) {
            return Some(index);
        }
        if matches!(character, '\n' | '\r') {
            if character == '\r' && chars.peek().is_some_and(|(_, next)| *next == '\n') {
                chars.next();
            }
            current = (current.0 + 1, 1);
        } else {
            current.1 += 1;
        }
    }
    None
}

fn next_character(raw: &mut Peekable<CharIndices<'_>>, style: char) -> Option<(usize, char)> {
    while let Some((position, character)) = raw.next() {
        let character = match (style, character) {
            ('\'', '\'') => {
                raw.next_if(|(_, next)| *next == '\'')?;
                '\''
            }
            ('"', '"') => return None,
            ('"', '\\') => escape(raw)?,
            _ => character,
        };
        if !blank(character) {
            return Some((position, character));
        }
    }
    None
}

fn blank(character: char) -> bool {
    matches!(character, ' ' | '\t' | '\r' | '\n')
}

fn escape(raw: &mut Peekable<CharIndices<'_>>) -> Option<char> {
    let (_, escaped) = raw.next()?;
    let digits = match escaped {
        'x' => 2,
        'u' => 4,
        'U' => 8,
        _ => 0,
    };
    if digits != 0 {
        let mut value = 0;
        for _ in 0..digits {
            value = value * 16 + raw.next()?.1.to_digit(16)?;
        }
        return char::from_u32(value);
    }
    Some(match escaped {
        '0' => '\0',
        'a' => '\x07',
        'b' => '\x08',
        't' => '\t',
        'n' => '\n',
        'v' => '\x0b',
        'f' => '\x0c',
        'r' => '\r',
        'e' => '\x1b',
        'N' => '\u{85}',
        '_' => '\u{a0}',
        'L' => '\u{2028}',
        'P' => '\u{2029}',
        _ => escaped,
    })
}
