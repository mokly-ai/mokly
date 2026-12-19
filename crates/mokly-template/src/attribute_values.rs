//! Find attribute value boundaries without treating template syntax as HTML text.

use std::ops::Range;

use crate::lexer::{BlockBoundary, Lexed, Tag};
use crate::markup::MarkupView;

pub(crate) struct LocatedValue {
    /// The extent of the value in the HTML view, including adjacent template tags.
    pub(crate) text: Range<usize>,
    pub(crate) end: usize,
    pub(crate) quoted: bool,
    pub(crate) quote_at: usize,
    /// Trailing statements can write the next attribute.
    pub(crate) written_end: usize,
}

pub(crate) fn locate(
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    name_end: usize,
    tag_end: usize,
) -> Option<LocatedValue> {
    let markup = view.text();
    let equals = skip_space(markup, name_end, tag_end);
    if markup.as_bytes().get(equals) != Some(&b'=') {
        return None;
    }
    let start = skip_space(markup, equals + 1, tag_end);
    let first = *markup.as_bytes().get(start)?;
    if matches!(first, b'\'' | b'"') {
        let end = start + 1 + markup.get(start + 1..tag_end)?.find(char::from(first))?;
        Some(LocatedValue {
            text: start + 1..end,
            written_end: end,
            end: end + 1,
            quoted: true,
            quote_at: view.authored_offset(start),
        })
    } else {
        let (end, written_end) = unquoted_end(view, lexed, start, tag_end);
        Some(LocatedValue {
            text: start..end,
            end,
            quoted: false,
            quote_at: view.authored_range(equals..start).end,
            written_end,
        })
    }
}

impl LocatedValue {
    pub(crate) fn mixed_unquoted(&self, view: &MarkupView<'_>, lexed: &Lexed<'_>) -> bool {
        if self.quoted {
            return false;
        }
        let range = view.authored_range(self.text.clone());
        let tags = lexed.tags_from(range.start);
        tags.first().is_some_and(|tag| tag.source.start < range.end)
            && balanced(tags.iter().take_while(|tag| tag.source.start < range.end))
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

fn skip_space(source: &str, offset: usize, limit: usize) -> usize {
    offset
        + source.as_bytes()[offset..limit]
            .iter()
            .take_while(|&&byte| html_space(byte))
            .count()
}

fn unquoted_end(
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    start: usize,
    limit: usize,
) -> (usize, usize) {
    let mut tags = lexed
        .tags_from(view.authored_offset(start))
        .iter()
        .map(|tag| (view.view_offset(tag.source.start), tag))
        .peekable();
    let mut cursor = start;
    let mut written_end = start;
    while cursor < limit {
        if let Some((_, tag)) = tags.next_if(|(tag_start, _)| *tag_start == cursor) {
            cursor += tag.source.len();
            if !tag.statement {
                written_end = cursor;
            }
            continue;
        }
        let literal_end = limit.min(tags.peek().map_or(limit, |(start, _)| *start));
        let length = view.text().as_bytes()[cursor..literal_end]
            .iter()
            .take_while(|&&byte| !html_space(byte) && byte != b'>')
            .count();
        cursor += length;
        if length != 0 {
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
