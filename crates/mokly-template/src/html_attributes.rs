//! Locate authored start-tag attributes that the template compiler lowers.

use std::ops::Range;

use html5gum::emitters::callback::{CallbackEmitter, CallbackEvent};
use html5gum::{Span, Tokenizer};

use crate::analysis::InvalidCondition;
use crate::attribute_values::{LocatedValue, locate};
use crate::control_attributes::{CONDITION, path_role};
use crate::html_layout::{CompileHtml, TextMode};
use crate::lexer::Lexed;
use crate::lowering::quote_value;
use crate::markup::MarkupView;
use crate::mixed_markup::{captured_prints, generated_elements, split_markup};
use crate::source_map::LiteralEdit;
use crate::value_path::{PathKind, path};

#[cfg(test)]
#[path = "_tests_/attribute_edge_tests.rs"]
mod attribute_edge_tests;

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

struct PendingAttribute {
    name: Range<usize>,
    path: Option<String>,
    condition_value: Option<String>,
}

#[derive(Default)]
pub(crate) struct WholeValues {
    pub(crate) attributes: Vec<Attribute>,
    pub(crate) invalid_conditions: Vec<InvalidCondition>,
    pub(crate) raw_text: Vec<Range<usize>>,
    pub(crate) attribute_text: Vec<Range<usize>>,
    pub(crate) ambiguous_text: Vec<Range<usize>>,
    pub(crate) literal_edits: Vec<LiteralEdit>,
    pub(crate) captured_prints: Vec<usize>,
}

pub(crate) fn whole_values(
    source: &str,
    lexed: &Lexed<'_>,
    html: CompileHtml<'_>,
    private: &str,
) -> WholeValues {
    let view = lexed.html_view();
    let layout = (html.layout)(view.text());
    let mut values = WholeValues::default();
    let alternate = split_markup(view, lexed, &layout);
    let start_of_split = alternate.as_ref().map_or(usize::MAX, |(_, start)| *start);
    let generated = generated_elements(view, lexed, &layout);
    values.captured_prints = captured_prints(view, lexed, &layout, start_of_split, &generated);
    values.raw_text = layout
        .text_elements
        .iter()
        .filter(|text| text.mode != TextMode::Rcdata && text.opening.start < start_of_split)
        .map(|text| view.authored_range(text.opening.end..text.text_end))
        .collect();
    let mut tags = layout.start_tags;
    if let Some((alternate, _)) = alternate {
        tags.extend((html.layout)(&alternate).start_tags);
        tags.sort_unstable_by_key(|tag| (tag.start, tag.end));
        tags.dedup_by_key(|tag| tag.start);
    }
    for tag in tags {
        let ambiguous =
            tag.start >= start_of_split || generated.iter().any(|range| range.contains(&tag.start));
        read_tag(
            source,
            view,
            lexed,
            tag,
            html,
            ambiguous.then_some(private),
            &mut values,
        );
    }
    values
}

fn read_tag(
    source: &str,
    view: &MarkupView<'_>,
    lexed: &Lexed<'_>,
    tag: Range<usize>,
    html: CompileHtml<'_>,
    alternative: Option<&str>,
    values: &mut WholeValues,
) {
    let ambiguous = alternative.is_some();
    let mut pending = Vec::new();
    let mut component = false;
    let emitter = CallbackEmitter::new(|event: CallbackEvent<'_>, span: Span| {
        let start = tag.start + span.start;
        let end = tag.start + span.end;
        match event {
            CallbackEvent::OpenStartTag { name } => {
                component = view.literal_tag_name(start + 1, name.len())
                    && std::str::from_utf8(name).is_ok_and(html.registered);
            }
            CallbackEvent::AttributeName { name } => pending.push(PendingAttribute {
                name: start..end,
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
            _ => {}
        }
        None::<std::convert::Infallible>
    });
    match Tokenizer::new_with_emitter(&view.text()[tag.clone()], emitter).finish() {
        Ok(()) => {}
        Err(error) => match error {},
    }
    let mut value_end = 0;
    for attribute in pending {
        if attribute.name.start < value_end {
            continue;
        }
        let located = locate(view, lexed, attribute.name.end, tag.end);
        if let Some(value) = &located {
            value_end = value.end;
        }
        match whole_value(
            view,
            lexed,
            attribute,
            located.as_ref(),
            component,
            ambiguous,
        ) {
            Some(Ok(attribute)) => values.attributes.push(attribute),
            Some(Err(condition)) if !ambiguous => values.invalid_conditions.push(condition),
            Some(Err(_)) => {}
            None => {
                if let Some(value) = located {
                    let authored = view.authored_range(value.text.clone());
                    if value.mixed_unquoted(view, lexed) {
                        quote_value(
                            source,
                            lexed,
                            value.quote_at..authored.end,
                            alternative,
                            &mut values.literal_edits,
                        );
                    }
                    if lexed
                        .tags_from(authored.start)
                        .first()
                        .is_some_and(|tag| tag.source.start < authored.end)
                    {
                        if ambiguous {
                            values.ambiguous_text.push(authored);
                        } else {
                            values.attribute_text.push(authored);
                        }
                    }
                }
            }
        }
    }
}

fn whole_value(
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
