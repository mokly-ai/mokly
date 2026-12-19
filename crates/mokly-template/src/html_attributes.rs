//! Locate authored start-tag attributes that the template compiler lowers.

use std::ops::Range;

use html5gum::emitters::callback::{CallbackEmitter, CallbackEvent};
use html5gum::{Span, State, Tokenizer, naive_next_state};

use crate::analysis::InvalidCondition;
use crate::attribute_values::{LocatedValue, html_space, locate};
use crate::control_attributes::{CONDITION, is_control_attribute};
use crate::lexer::Lexed;
use crate::source_map::LiteralEdit;
use crate::value_path::{PathKind, is_condition, path};

#[cfg(test)]
#[path = "_tests_/attribute_edge_tests.rs"]
mod attribute_edge_tests;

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
    condition_value: Option<String>,
}

#[derive(Default)]
pub(crate) struct WholeValues<'a> {
    pub(crate) attributes: Vec<Attribute<'a>>,
    pub(crate) invalid_conditions: Vec<InvalidCondition>,
    pub(crate) raw_text: Vec<Range<usize>>,
    pub(crate) attribute_text: Vec<Range<usize>>,
    pub(crate) literal_edits: Vec<LiteralEdit>,
}

pub(crate) fn whole_values<'a>(source: &'a str, lexed: &Lexed<'_>) -> WholeValues<'a> {
    let scan = lexed.markup_view();
    let mut values = WholeValues::default();
    let mut pending = Vec::new();
    let mut component = false;
    let mut next_state = None;
    let mut raw_start = None;
    let emitter = CallbackEmitter::new(|event: CallbackEvent<'_>, span: Span| {
        match event {
            CallbackEvent::OpenStartTag { name } => {
                pending.clear();
                component = literal_component(source, &scan, lexed, name, span.start);
                // Mokly parses authored HTML with scripting disabled.
                next_state = (name != b"noscript")
                    .then(|| naive_next_state(name))
                    .flatten();
            }
            CallbackEvent::AttributeName { name } => pending.push(PendingAttribute {
                name: span.start..span.end,
                path: None,
                condition_value: name
                    .eq_ignore_ascii_case(CONDITION.as_str().as_bytes())
                    .then(String::new),
            }),
            CallbackEvent::AttributeValue { value } => {
                if let Some(attribute) = pending.last_mut() {
                    attribute.path = std::str::from_utf8(value)
                        .ok()
                        .and_then(path)
                        .map(str::to_owned);
                    if let Some(text) = &mut attribute.condition_value {
                        *text = String::from_utf8_lossy(value).into_owned();
                    }
                }
            }
            CallbackEvent::CloseStartTag { .. } => {
                let mut value_end = 0;
                for attribute in pending.drain(..) {
                    if attribute.name.start < value_end {
                        continue;
                    }
                    let located = locate(source, &scan, lexed, attribute.name.end, span.end);
                    if let Some(value) = &located {
                        value_end = value.end;
                    }
                    match whole_value(source, &scan, lexed, attribute, located.as_ref(), component)
                    {
                        Some(Ok(attribute)) => values.attributes.push(attribute),
                        Some(Err(condition)) => values.invalid_conditions.push(condition),
                        None => {
                            if let Some(value) = located {
                                if value.mixed_unquoted(lexed) {
                                    quote_value(
                                        source,
                                        lexed,
                                        value.text.clone(),
                                        &mut values.literal_edits,
                                    );
                                }
                                if lexed
                                    .tags_from(value.text.start)
                                    .first()
                                    .is_some_and(|tag| tag.source.start < value.text.end)
                                {
                                    values.attribute_text.push(value.text);
                                }
                            }
                        }
                    }
                }
                if matches!(
                    next_state,
                    Some(State::RawText | State::PlainText | State::ScriptData)
                ) {
                    raw_start = Some(span.end);
                }
                return next_state.take();
            }
            CallbackEvent::EndTag { .. } => {
                if let Some(start) = raw_start.take() {
                    values.raw_text.push(start..span.start);
                }
            }
            _ => {}
        }
        None
    });
    let mut tokens = Tokenizer::new_with_emitter(scan.as_ref(), emitter);
    while let Some(result) = tokens.next() {
        match result {
            Ok(state) => tokens.set_state(state),
            Err(error) => match error {},
        }
    }
    if let Some(start) = raw_start {
        values.raw_text.push(start..source.len());
    }
    values
}

fn literal_component(
    source: &str,
    scan: &str,
    lexed: &Lexed<'_>,
    name: &[u8],
    start: usize,
) -> bool {
    let range = start + 1..start + 1 + name.len();
    name.contains(&b'-')
        && !name.starts_with(b"mokly-")
        && source.as_bytes().get(range.clone()) == scan.as_bytes().get(range.clone())
        && source
            .as_bytes()
            .get(lexed.dropped.skip(range.end))
            .is_some_and(|byte| html_space(*byte) || matches!(byte, b'/' | b'>'))
}

fn whole_value<'a>(
    source: &'a str,
    scan: &str,
    lexed: &Lexed<'_>,
    attribute: PendingAttribute,
    located: Option<&LocatedValue>,
    component: bool,
) -> Option<Result<Attribute<'a>, InvalidCondition>> {
    let PendingAttribute {
        name,
        path,
        condition_value,
    } = attribute;
    let name_text = source.get(name.clone()).filter(|text| !text.is_empty())?;
    let dynamic_name = name_text != scan.get(name.clone())?;
    let condition = condition_value.filter(|_| !dynamic_name && is_condition(name_text));
    let Some(located) = located else {
        return condition.map(|value| {
            Err(InvalidCondition {
                offset: name.start,
                value,
            })
        });
    };
    let text = source.get(located.visible.clone())?;
    let literal = scan.get(located.visible.clone())? == text;
    let path = literal.then(|| located.value_path(text, path)).flatten();
    let mut end = located.end;
    let value = if let Some(decoded) = condition {
        let Some(path) = path else {
            return Some(Err(InvalidCondition {
                offset: name.start,
                value: if literal { decoded } else { text.to_owned() },
            }));
        };
        WholeValue::Path {
            path,
            kind: PathKind::Condition,
        }
    } else if let Some(path) = path.filter(|_| component && !is_control_attribute(name_text)) {
        WholeValue::Path {
            path,
            kind: if dynamic_name {
                PathKind::ComputedName
            } else {
                PathKind::Prop
            },
        }
    } else {
        let start = located.visible.start;
        let tag = lexed.tags_from(start).first()?;
        if tag.statement || tag.source != (start..located.written_end) {
            return None;
        }
        let unquoted = located.quote.is_none();
        if unquoted {
            end = tag.source.end;
        }
        WholeValue::Expression {
            opener: start,
            unquoted,
        }
    };
    Some(Ok(Attribute {
        name: name_text,
        source: name.start..end,
        value,
        dynamic_name,
    }))
}

fn quote_value(source: &str, lexed: &Lexed<'_>, range: Range<usize>, edits: &mut Vec<LiteralEdit>) {
    edits.push(LiteralEdit::quote(range.start));
    for (relative, _) in source[range.clone()].match_indices('"') {
        let at = range.start + relative;
        let index = lexed.tags.partition_point(|tag| tag.source.end <= at);
        if lexed.dropped.skip(at) == at
            && !lexed
                .tags
                .get(index)
                .is_some_and(|tag| tag.source.contains(&at))
        {
            edits.push(LiteralEdit {
                source: at..at + 1,
                text: "&quot;",
            });
        }
    }
    edits.push(LiteralEdit::quote(range.end));
}
