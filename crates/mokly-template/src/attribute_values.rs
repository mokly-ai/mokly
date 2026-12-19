//! Locate authored attribute value boundaries and classify whole values.

use std::ops::Range;

use crate::analysis::InvalidCondition;
use crate::control_attributes::path_role;
use crate::lexer::{BlockBoundary, Lexed, Tag};
use crate::markup::MarkupView;
use crate::value_path::PathKind;

pub(crate) struct Attribute {
    pub(crate) name: String,
    pub(crate) name_end: usize,
    pub(crate) source: Range<usize>,
    pub(crate) value: WholeValue,
    pub(crate) dynamic_name: bool,
    pub(crate) component: bool,
    pub(crate) ambiguous: bool,
    pub(crate) fallback: Fallback,
}

pub(crate) enum Fallback {
    Attribute { before: String, after: String },
    Path(String),
}

pub(crate) enum WholeValue {
    Expression { opener: usize, unquoted: bool },
    Path { path: String, kind: PathKind },
}

pub(crate) struct PendingAttribute {
    pub(crate) name: Range<usize>,
    pub(crate) path: Option<String>,
    pub(crate) condition_value: Option<String>,
}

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

pub(crate) fn whole_value(
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    attribute: PendingAttribute,
    located: Option<&LocatedValue>,
    component: bool,
    ambiguous: bool,
) -> Option<Result<Attribute, InvalidCondition>> {
    let PendingAttribute {
        name,
        path,
        condition_value,
    } = attribute;
    let name_text = view
        .text()
        .get(name.clone())
        .filter(|text| !text.is_empty())?;
    let dynamic_name = !view.is_literal(name.clone());
    let authored_name = view.authored_range(name);
    let role = if dynamic_name {
        Some(PathKind::ComputedName)
    } else {
        path_role(name_text, component)
    };
    let condition = condition_value.filter(|_| matches!(role, Some(PathKind::Condition)));
    let Some(located) = located else {
        return condition.map(|value| {
            Err(InvalidCondition {
                offset: authored_name.start,
                value,
            })
        });
    };
    let text = view.text().get(located.text.clone())?;
    let literal = view.is_literal(located.text.clone());
    let path = path.filter(|_| literal);
    let mut end = view.authored_range(located.text.start..located.end).end;
    let value = if let Some(decoded) = condition {
        let Some(path) = path else {
            return Some(Err(InvalidCondition {
                offset: authored_name.start,
                value: if literal { decoded } else { text.to_owned() },
            }));
        };
        WholeValue::Path {
            path,
            kind: PathKind::Condition,
        }
    } else if let (Some(path), Some(kind)) = (path, role) {
        WholeValue::Path { path, kind }
    } else {
        let start = view.authored_offset(located.text.start);
        let tag = lexed.tags_from(start).first()?;
        if tag.statement
            || view.view_offset(tag.source.end) != located.written_end
            || tag.source.start != start
        {
            return None;
        }
        let unquoted = !located.quoted;
        if unquoted {
            end = tag.source.end;
        }
        WholeValue::Expression {
            opener: start,
            unquoted,
        }
    };
    let tag_end = if matches!(value, WholeValue::Expression { unquoted: true, .. }) {
        located.written_end
    } else {
        located.end
    };
    let name_start = view.view_offset(authored_name.start);
    let fallback = if matches!(value, WholeValue::Path { .. }) {
        Fallback::Path(view.text()[name_start..tag_end].to_owned())
    } else {
        Fallback::Attribute {
            before: view.text()[name_start..located.text.start].to_owned(),
            after: view.text()[located.written_end..tag_end].to_owned(),
        }
    };
    Some(Ok(Attribute {
        name: name_text.to_owned(),
        name_end: authored_name.end,
        source: authored_name.start..end,
        value,
        dynamic_name,
        component,
        ambiguous,
        fallback,
    }))
}
