//! HTML token validation shared by screens, components, and complete pages.

use std::collections::BTreeSet;

use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;

use crate::diagnostic::{Code, Issue, Warning};
use crate::html_tokens::{self, StartTag, Token};
use crate::template_role::TemplateRole;
use crate::template_types::{ElementRegistry, Template};
use crate::{template_compile, template_props};

#[derive(Default)]
pub(crate) struct Validation {
    pub(crate) issues: Vec<Issue>,
    pub(crate) warnings: Vec<Warning>,
    pub(crate) components: BTreeSet<String>,
}

#[cfg(test)]
#[path = "_tests_/template_offset_tests.rs"]
mod template_offset_tests;

pub(crate) fn validate(
    engine: &mut Engine,
    name: &str,
    template: &Template,
    schema: &PropSchema,
    role: TemplateRole<'_>,
    registry: &ElementRegistry,
    failed: &BTreeSet<String>,
) -> Validation {
    let mut markup_result = None;
    let analysis = engine.compile_for_discovery(name, &template.body, schema, |markup, blanked| {
        markup_result = blanked
            .map(|blanked| validate_markup(template, blanked, markup, role, registry, failed));
        template_compile::ignored_template_values(template, markup, blanked, !role.entry_body())
    });
    let analysis = match analysis {
        Ok(analysis) => analysis,
        Err(error) => {
            let mut result = markup_result.unwrap_or_default();
            result
                .issues
                .extend(template_compile::issues(template, role, error));
            return result;
        }
    };
    let mut result = markup_result.unwrap_or_else(|| {
        validate_markup(
            template,
            &analysis.blanked_source,
            &analysis.markup_view(),
            role,
            registry,
            failed,
        )
    });
    result
        .issues
        .extend(template_props::issues(analysis, template, schema, role));
    result
        .warnings
        .extend(template_props::unused(analysis, schema, role));
    result
}

fn validate_markup(
    template: &Template,
    blanked: &str,
    markup: &str,
    role: TemplateRole<'_>,
    registry: &ElementRegistry,
    failed: &BTreeSet<String>,
) -> Validation {
    let mut checker = Checker {
        template,
        blanked,
        markup,
        role,
        registry,
        failed,
        stack: Vec::new(),
        result: Validation::default(),
    };
    let mut document_tags = [0, 0, 0];
    let mut warned_attributes = BTreeSet::new();
    for parsed in template_compile::presence_tokens(template, blanked, markup) {
        match parsed.token {
            Token::StartTag(tag) => {
                for attribute in parsed.ignored_attributes {
                    if !warned_attributes.insert(attribute.clone()) {
                        continue;
                    }
                    checker.result.warnings.push(Warning {
                        code: "html-ignore-attribute",
                        subject: role.warning_subject(),
                        message: html_tokens::ignore_warning_message(&attribute, &tag.name),
                    });
                }
                for (i, name) in ["html", "head", "body"].iter().enumerate() {
                    if tag.name.as_slice() == name.as_bytes() {
                        document_tags[i] += 1;
                    }
                }
                checker.start(tag);
            }
            Token::EndTag(tag) => {
                let name = if checker.filled(tag.span.start + 2, tag.name.len()) {
                    "".into()
                } else {
                    String::from_utf8_lossy(&tag.name)
                };
                if let Some(index) = checker.stack.iter().rposition(|entry| entry == &name) {
                    checker.stack.truncate(index);
                }
            }
            Token::String(text) => {
                let text_value = String::from_utf8_lossy(&text.value);
                if text_value.char_indices().any(|(index, character)| {
                    !character.is_whitespace() && !checker.filled(text.source_offset(index), 1)
                }) {
                    checker.slot_content("children", text.span.start);
                }
            }
            _ => {}
        }
    }
    if template.page
        && (!blanked
            .trim_start()
            .to_ascii_lowercase()
            .starts_with("<!doctype html>")
            || document_tags != [1, 1, 1])
    {
        checker.fail(
            Code::HtmlElement,
            fixed!(
                "page must start with <!doctype html> and contain one html, head and body element"
            ),
            0,
        );
    }
    checker.result
}

struct Checker<'a> {
    template: &'a Template,
    blanked: &'a str,
    markup: &'a str,
    role: TemplateRole<'a>,
    registry: &'a ElementRegistry,
    failed: &'a BTreeSet<String>,
    stack: Vec<String>,
    result: Validation,
}

impl Checker<'_> {
    fn filled(&self, start: usize, length: usize) -> bool {
        template_compile::filled(self.blanked, self.markup, start, length)
    }

    fn location(&self, offset: usize) -> SourceLocation {
        self.role.location(self.template, offset)
    }
    fn fail(&mut self, code: Code, message: impl Into<MessageText>, offset: usize) {
        self.result
            .issues
            .push(Issue::new(code, message).at(self.location(offset)));
    }
    fn slot_content(&mut self, name: &str, offset: usize) {
        if let Some(parent) = self.stack.last().and_then(|name| self.registry.get(name))
            && !self.failed.contains(&parent.path)
            && !parent.slots.iter().any(|slot| slot == name)
        {
            let message = MessageText::from(fixed!("component "))
                .input(&parent.path)
                .fixed(fixed!(" does not declare slot "))
                .input(name);
            self.fail(Code::HtmlSlot, message, offset);
        }
    }
    fn start(&mut self, tag: StartTag) {
        let name = String::from_utf8_lossy(&tag.name).into_owned();
        let literal = !self.filled(tag.span.start + 1, tag.name.len());
        let component = literal.then(|| self.registry.get(&name)).flatten();
        if literal
            && self.role.check_elements()
            && ((!self.template.page
                && matches!(name.as_str(), "script" | "html" | "head" | "body" | "base"))
                || (name.starts_with("mokly-")
                    && !matches!(name.as_str(), "mokly-ignore" | "mokly-ignore-scope")))
        {
            self.fail(
                Code::HtmlElement,
                MessageText::from(fixed!("forbidden element ")).input(&name),
                tag.span.start,
            );
        } else if literal
            && self.role.check_elements()
            && name.contains('-')
            && !name.starts_with("mokly-")
            && component.is_none()
        {
            self.fail(
                Code::HtmlElement,
                MessageText::from(fixed!("unknown element ")).input(&name),
                tag.span.start,
            );
        }
        if let Some(slot_name) = self.literal_slot(&tag, b"slot") {
            self.slot_content(&slot_name, tag.span.start);
        }
        if literal
            && name == "slot"
            && let Some(slot) = self.literal_slot(&tag, b"name")
            && !self.role.slots().is_some_and(|slots| slots.contains(&slot))
        {
            self.fail(
                Code::HtmlSlot,
                MessageText::from(fixed!("undeclared slot placeholder ")).input(slot),
                tag.span.start,
            );
        }
        if let Some(component) = component {
            self.result.components.insert(component.path.clone());
            let table = self.stack.iter().rposition(|name| name == "table");
            if table.is_some_and(|index| {
                !self.stack[index + 1..]
                    .iter()
                    .any(|name| matches!(name.as_str(), "td" | "th" | "caption"))
            }) {
                self.result.warnings.push(Warning {
                    code: "html-foster-parented",
                    subject: self.role.warning_subject(),
                    message: MessageText::from(fixed!("component element "))
                        .input(&name)
                        .fixed(fixed!(" is moved out of <"))
                        .input(self.stack.last().map_or("table", String::as_str))
                        .fixed(fixed!("> by HTML parsing")),
                });
            }
        }
        if let Some(value) = tag.attributes.get(b"mokly-viewport".as_slice())
            && !matches!(value.value.as_slice(), b"mobile" | b"desktop")
        {
            self.fail(
                Code::HtmlAttribute,
                fixed!("mokly-viewport must be mobile or desktop"),
                value.span.start,
            );
        }
        if !tag.self_closing
            && !matches!(
                name.as_str(),
                "area"
                    | "base"
                    | "br"
                    | "col"
                    | "embed"
                    | "hr"
                    | "img"
                    | "input"
                    | "link"
                    | "meta"
                    | "param"
                    | "source"
                    | "track"
                    | "wbr"
            )
        {
            self.stack.push(if literal { name } else { String::new() });
        }
    }

    fn literal_slot(&self, tag: &StartTag, attribute: &[u8]) -> Option<String> {
        let Some(value) = tag.attributes.get(attribute) else {
            return Some("children".into());
        };
        let span = value.source_map.span;
        let range = span.start..span.end;
        (self.template.body.as_bytes().get(range.clone()) == self.blanked.as_bytes().get(range))
            .then(|| String::from_utf8_lossy(&value.value).into_owned())
    }
}
