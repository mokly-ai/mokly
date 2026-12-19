//! Locate authored start-tag attributes that the template compiler lowers.

use std::collections::BTreeSet;
use std::ops::Range;

use html5gum::emitters::callback::{CallbackEmitter, CallbackEvent};
use html5gum::{Span, Tokenizer};

use crate::analysis::InvalidCondition;
use crate::attribute_values::{Attribute, PendingAttribute, locate, whole_value};
use crate::captured_tags::CapturedTags;
use crate::control_attributes::CONDITION;
use crate::html_layout::{CompileHtml, TextMode};
use crate::lexer::Lexed;
use crate::lowering::quote_value;
use crate::markup::MarkupView;
use crate::mixed_markup::{capture_ranges, captured_prints, generated_elements, split_markup};
use crate::source_map::LiteralEdit;
use crate::value_path::path;

#[cfg(test)]
#[path = "_tests_/attribute_edge_tests.rs"]
mod attribute_edge_tests;

#[derive(Default)]
pub(crate) struct WholeValues {
    pub(crate) attributes: Vec<Attribute>,
    pub(crate) invalid_conditions: Vec<InvalidCondition>,
    pub(crate) raw_text: Vec<Range<usize>>,
    pub(crate) attribute_text: Vec<Range<usize>>,
    pub(crate) ambiguous_text: Vec<Range<usize>>,
    pub(crate) literal_edits: Vec<LiteralEdit>,
    pub(crate) captured_prints: Vec<usize>,
    pub(crate) captured_tags: CapturedTags,
    pub(crate) component_names: BTreeSet<String>,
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
    let captures = capture_ranges(lexed);
    values.captured_prints =
        captured_prints(view, lexed, &layout, start_of_split, &generated, &captures);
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
    for tag in &tags {
        let ambiguous =
            tag.start >= start_of_split || generated.iter().any(|range| range.contains(&tag.start));
        read_tag(
            source,
            view,
            lexed,
            tag.clone(),
            html,
            ambiguous.then_some(private),
            &mut values,
        );
    }
    values.captured_tags =
        CapturedTags::collect(view, lexed, &tags, &captures, &mut values.literal_edits);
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
    let mut component = None;
    let emitter = CallbackEmitter::new(|event: CallbackEvent<'_>, span: Span| {
        let start = tag.start + span.start;
        let end = tag.start + span.end;
        match event {
            CallbackEvent::OpenStartTag { name } => {
                component = std::str::from_utf8(name).ok().and_then(|name| {
                    view.tag_name(start + 1, name, name.len())
                        .component(|name| (html.registered)(name).then(|| name.to_owned()))
                });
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
    let is_component = component.is_some();
    values.component_names.extend(component);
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
            is_component,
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
