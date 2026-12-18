//! Locate authored start-tag attributes that the template compiler lowers.

use std::ops::Range;

use html5gum::emitters::callback::{CallbackEmitter, CallbackEvent};
use html5gum::{Span, Tokenizer, naive_next_state};

use crate::error::TemplateError;
use crate::lexer::{Lexed, Tag};
use crate::value_path::{PathKind, condition_error, is_condition, is_reserved, path};

pub(crate) struct Attribute<'a> {
    pub(crate) name: &'a str,
    pub(crate) source: Range<usize>,
    pub(crate) value: WholeValue,
    pub(crate) dynamic_name: bool,
}

pub(crate) enum WholeValue {
    Expression { opener: usize, unquoted: bool },
    Path { path: String, kind: PathKind },
}

struct PendingAttribute {
    name: Range<usize>,
    path: Option<String>,
}

pub(crate) fn whole_values<'a>(
    source: &'a str,
    lexed: &Lexed<'_>,
) -> Result<Vec<Attribute<'a>>, TemplateError> {
    let expressions: Vec<_> = lexed.tags.iter().filter(|tag| !tag.statement).collect();
    // Keep unquoted expressions in one attribute value during tokenization.
    let mut scan = lexed.blanked.clone();
    for tag in &expressions {
        scan.replace_range(tag.source.clone(), &"x".repeat(tag.source.len()));
    }
    let mut attributes = Vec::new();
    let mut pending = Vec::new();
    let mut component = false;
    let mut next_state = None;
    let emitter = CallbackEmitter::new(|event: CallbackEvent<'_>, span: Span| {
        match event {
            CallbackEvent::OpenStartTag { name } => {
                pending.clear();
                component = literal_component(source, &scan, name, span.start);
                // Mokly parses authored HTML with scripting disabled.
                next_state = (name != b"noscript")
                    .then(|| naive_next_state(name))
                    .flatten();
            }
            CallbackEvent::AttributeName { .. } => pending.push(PendingAttribute {
                name: span.start..span.end,
                path: None,
            }),
            CallbackEvent::AttributeValue { value } => {
                if let Some(attribute) = pending.last_mut() {
                    attribute.path = std::str::from_utf8(value)
                        .ok()
                        .and_then(path)
                        .map(str::to_owned);
                }
            }
            CallbackEvent::CloseStartTag { .. } => {
                attributes.extend(pending.drain(..).filter_map(|attribute| {
                    whole_value(source, &scan, attribute, span.end, component, &expressions)
                }));
                return next_state.take();
            }
            _ => {}
        }
        None
    });
    let mut tokens = Tokenizer::new_with_emitter(scan.as_str(), emitter);
    while let Some(result) = tokens.next() {
        match result {
            Ok(state) => tokens.set_state(state),
            Err(error) => match error {},
        }
    }
    attributes.into_iter().collect()
}

fn literal_component(source: &str, scan: &str, name: &[u8], start: usize) -> bool {
    let range = start + 1..start + 1 + name.len();
    name.contains(&b'-')
        && !name.starts_with(b"mokly-")
        && source.as_bytes().get(range.clone()) == scan.as_bytes().get(range.clone())
        && source
            .as_bytes()
            .get(range.end)
            .is_some_and(|byte| html_space(char::from(*byte)) || matches!(byte, b'/' | b'>'))
}

fn whole_value<'a>(
    source: &'a str,
    scan: &str,
    attribute: PendingAttribute,
    tag_end: usize,
    component: bool,
    expressions: &[&Tag],
) -> Option<Result<Attribute<'a>, TemplateError>> {
    let PendingAttribute { name, path } = attribute;
    let name_text = source.get(name.clone()).filter(|text| !text.is_empty())?;
    let dynamic_name = name_text != scan.get(name.clone())?;
    let condition = !dynamic_name && is_condition(name_text);
    let located = locate_value(scan, name.end, tag_end).filter(|located| {
        source.get(name.end..located.text.start) == scan.get(name.end..located.text.start)
    });
    let Some(located) = located else {
        return condition.then(|| Err(condition_error(name.start)));
    };
    let value = source.get(located.text.clone())?;
    let literal = scan.get(located.text.clone())? == value
        && (!located.unquoted
            || source.as_bytes().get(located.end) == scan.as_bytes().get(located.end));
    let path = path.filter(|_| literal);
    let value = if condition {
        let Some(path) = path else {
            return Some(Err(condition_error(name.start)));
        };
        WholeValue::Path {
            path,
            kind: PathKind::Condition,
        }
    } else if let Some(path) = path.filter(|_| component && !is_reserved(name_text)) {
        WholeValue::Path {
            path,
            kind: if dynamic_name {
                PathKind::ComputedName
            } else {
                PathKind::Prop
            },
        }
    } else {
        let index = expressions.partition_point(|tag| tag.source.start < located.text.start);
        if expressions.get(index)?.source != located.text {
            return None;
        }
        WholeValue::Expression {
            opener: located.text.start,
            unquoted: located.unquoted,
        }
    };
    Some(Ok(Attribute {
        name: name_text,
        source: name.start..located.end,
        value,
        dynamic_name,
    }))
}

struct LocatedValue {
    text: Range<usize>,
    end: usize,
    unquoted: bool,
}

fn locate_value(scan: &str, name_end: usize, tag_end: usize) -> Option<LocatedValue> {
    let value = scan
        .get(name_end..tag_end)?
        .trim_start_matches(html_space)
        .strip_prefix('=')?
        .trim_start_matches(html_space);
    let start = tag_end - value.len();
    let first = *value.as_bytes().first()?;
    if matches!(first, b'\'' | b'"') {
        let end = start + 1 + value[1..].find(char::from(first))?;
        Some(LocatedValue {
            text: start + 1..end,
            end: end + 1,
            unquoted: false,
        })
    } else {
        let end = start + value.find(|c| html_space(c) || c == '>')?;
        Some(LocatedValue {
            text: start..end,
            end,
            unquoted: true,
        })
    }
}

fn html_space(c: char) -> bool {
    matches!(c, ' ' | '\t' | '\n' | '\r' | '\u{c}')
}
