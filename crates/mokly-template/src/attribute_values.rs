//! Find attribute value boundaries without treating template syntax as HTML text.

use std::ops::Range;

use html5gum::{Token, Tokenizer};

use crate::lexer::{BlockBoundary, Lexed, Tag};
use crate::value_path::path;

pub(crate) struct LocatedValue {
    /// The extent of the value, including adjacent template tags.
    pub(crate) text: Range<usize>,
    /// The same value with dropped bytes removed at its edges.
    pub(crate) visible: Range<usize>,
    pub(crate) end: usize,
    pub(crate) quote: Option<char>,
    /// The end to compare with a whole print. Trailing statements can write the next attribute.
    pub(crate) written_end: usize,
}

pub(crate) fn locate(
    source: &str,
    markup: &str,
    lexed: &Lexed<'_>,
    name_end: usize,
    tag_end: usize,
) -> Option<LocatedValue> {
    let (equals, _) = skip_space(source, lexed, name_end, tag_end);
    if source.as_bytes().get(equals) != Some(&b'=') {
        return None;
    }
    let (start, quote_start) = skip_space(source, lexed, equals + 1, tag_end);
    let first = *source.as_bytes().get(start)?;
    if matches!(first, b'\'' | b'"') {
        let quote = char::from(first);
        let end = start + 1 + markup.get(start + 1..tag_end)?.find(quote)?;
        let text = start + 1..end;
        let visible = lexed.dropped.trim(text.clone());
        Some(LocatedValue {
            text,
            written_end: visible.end,
            visible,
            end: end + 1,
            quote: Some(quote),
        })
    } else {
        let (end, written_end) = unquoted_end(source, lexed, start, tag_end);
        let text = quote_start..end;
        Some(LocatedValue {
            visible: lexed.dropped.trim(text.clone()),
            text,
            end,
            quote: None,
            written_end,
        })
    }
}

impl LocatedValue {
    /// Decode the exposed literal after stripping the dropped bytes at its edges.
    pub(crate) fn value_path(&self, literal: &str, decoded_path: Option<String>) -> Option<String> {
        decoded_path.or_else(|| {
            path(literal).map(str::to_owned).or_else(|| {
                if !literal.contains('&') || self.text == self.visible {
                    return None;
                }
                let open = self.quote.unwrap_or('"');
                let input = format!("<i a={open}{literal}{open}>");
                Tokenizer::new(input.as_str()).find_map(|token| {
                    let Ok(Token::StartTag(tag)) = token else {
                        return None;
                    };
                    let value = tag.attributes.get(b"a".as_slice())?;
                    path(std::str::from_utf8(value).ok()?).map(str::to_owned)
                })
            })
        })
    }

    pub(crate) fn mixed_unquoted(&self, lexed: &Lexed<'_>) -> bool {
        if self.quote.is_some() {
            return false;
        }
        let tags = lexed.tags_from(self.text.start);
        tags.first()
            .is_some_and(|tag| tag.source.start < self.text.end)
            && balanced(
                tags.iter()
                    .take_while(|tag| tag.source.start < self.text.end),
            )
    }
}

fn balanced<'a>(tags: impl Iterator<Item = &'a Tag>) -> bool {
    let mut depth = 0;
    for tag in tags {
        match tag.block {
            Some(BlockBoundary::Open(_)) => depth += 1,
            Some(BlockBoundary::Close | BlockBoundary::Branch) if depth == 0 => return false,
            Some(BlockBoundary::Close) => depth -= 1,
            _ => {}
        }
    }
    depth == 0
}

/// Return the first visible byte and the point after the last preserved space.
fn skip_space(source: &str, lexed: &Lexed<'_>, mut offset: usize, end: usize) -> (usize, usize) {
    let mut after_space = offset;
    while offset < end {
        let next = lexed.dropped.skip(offset);
        if next != offset {
            offset = next;
        } else if html_space(source.as_bytes()[offset]) {
            offset += 1;
            after_space = offset;
        } else {
            break;
        }
    }
    (offset, after_space)
}

fn unquoted_end(source: &str, lexed: &Lexed<'_>, start: usize, limit: usize) -> (usize, usize) {
    let mut tags = lexed.tags_from(start).iter().peekable();
    let mut cursor = start;
    let mut written_end = start;
    while cursor < limit {
        let dropped = lexed.dropped.after(cursor);
        if let Some(range) = dropped.filter(|range| range.contains(&cursor)) {
            cursor = range.end.min(limit);
            continue;
        }
        if let Some(tag) = tags.next_if(|tag| tag.source.start == cursor) {
            cursor = tag.source.end;
            if !tag.statement {
                written_end = cursor;
            }
            continue;
        }
        let literal_end = limit
            .min(tags.peek().map_or(limit, |tag| tag.source.start))
            .min(dropped.map_or(limit, |range| range.start));
        let length = source.as_bytes()[cursor..literal_end]
            .iter()
            .take_while(|&&byte| !html_space(byte) && byte != b'>')
            .count();
        if length != 0 {
            cursor += length;
            written_end = cursor;
        }
        if cursor < literal_end {
            break;
        }
    }
    (cursor, written_end)
}

pub(crate) fn html_space(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\n' | b'\r' | b'\x0c')
}
