//! Authored attributes and diagnostic locations at the template compile boundary.

use std::ops::Range;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_template::error::{ForbiddenKind, TemplateError};

use crate::diagnostic::{Code, Issue};
use crate::html_input::DeliveredHtml;
use crate::html_tokens::{self, ParsedToken, Token, reserved_navigation_attribute};
use crate::template_role::TemplateRole;
use crate::template_types::{Template, ignore_attribute_allowed};

fn tokens<'a>(template: &Template, markup: &'a str) -> impl Iterator<Item = ParsedToken> + use<'a> {
    let html = if template.page {
        DeliveredHtml::document(markup)
    } else {
        DeliveredHtml::fragment(markup)
    };
    html_tokens::parse(html)
}

pub(crate) fn filled(blanked: &str, markup: &str, start: usize, length: usize) -> bool {
    let range = start..start + length;
    blanked.as_bytes().get(range.clone()) != markup.as_bytes().get(range)
}

/// Check authored attributes after dropping placeholder names from the tokenization view.
pub(crate) fn presence_tokens<'a>(
    template: &Template,
    blanked: &'a str,
    markup: &'a str,
) -> impl Iterator<Item = ParsedToken> + use<'a> {
    tokens(template, markup).map(move |mut parsed| {
        if let Token::StartTag(tag) = &mut parsed.token {
            tag.attributes
                .retain(|name, value| !filled(blanked, markup, value.span.start, name.len()));
        }
        html_tokens::normalize(parsed.token, true)
    })
}

pub(crate) fn ignored_template_values(
    template: &Template,
    markup: &str,
    blanked: Option<&str>,
    saved_slot: bool,
) -> Vec<Range<usize>> {
    if !markup
        .as_bytes()
        .windows(b"mokly-ignore".len())
        .any(|part| part.eq_ignore_ascii_case(b"mokly-ignore"))
    {
        return Vec::new();
    }
    let blanked = blanked.unwrap_or(markup);
    let mut ignored = Vec::new();
    for parsed in tokens(template, markup) {
        let Token::StartTag(tag) = parsed.token else {
            continue;
        };
        let element = String::from_utf8_lossy(&tag.name);
        for (name, value) in tag.attributes {
            let reads_value = ignore_attribute_allowed(&element, &String::from_utf8_lossy(&name))
                || (saved_slot
                    && element == "mokly-ignore"
                    && reserved_navigation_attribute(&name));
            if !filled(blanked, markup, value.span.start, name.len()) && !reads_value {
                let span = value.source_map.span;
                let range = span.start..span.end;
                if template.body.get(range.clone()).is_some_and(|text| {
                    ["{{", "{%", "{#"]
                        .iter()
                        .any(|opener| text.contains(opener))
                }) {
                    ignored.push(range);
                }
            }
        }
    }
    ignored
}

pub(crate) fn issues(
    template: &Template,
    role: TemplateRole<'_>,
    error: TemplateError,
) -> Vec<Issue> {
    let offset = error.offset().unwrap_or(0);
    match error {
        TemplateError::Forbidden { constructs, .. } => constructs
            .into_iter()
            .map(|item| {
                let name = match item.kind {
                    ForbiddenKind::Include => fixed!("include"),
                    ForbiddenKind::Import => fixed!("import"),
                    ForbiddenKind::From => fixed!("from"),
                    ForbiddenKind::Extends => fixed!("extends"),
                    ForbiddenKind::Block => fixed!("block"),
                    ForbiddenKind::AutoEscape => fixed!("autoescape"),
                    ForbiddenKind::Safe => fixed!("safe"),
                };
                let message =
                    MessageText::from(fixed!("forbidden template construct ")).fixed(name);
                Issue::new(Code::HtmlTemplate, message)
                    .at(role.compile_location(template, item.opener))
            })
            .collect(),
        TemplateError::Syntax { source, .. }
        | TemplateError::Render { source, .. }
        | TemplateError::Fuel { source, .. }
        | TemplateError::Props { source, .. } => {
            let mut message = MessageText::from(fixed!("invalid template syntax"));
            if let Some(detail) = source.detail() {
                message.push_fixed(fixed!(": "));
                message.push_input(detail);
            }
            vec![
                Issue::new(Code::HtmlTemplate, message).at(role.compile_location(template, offset)),
            ]
        }
    }
}
