//! HTML token validation shared by screens, components, and complete pages.

use std::collections::BTreeSet;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::prop_schema::PropSchema;
use mokly_template::engine::Engine;
use mokly_template::markup::MarkupView;
use mokly_template::tag_name::TagName;

use crate::diagnostic::{Code, Issue, Warning};
use crate::html_tokens::{self, Spanned, StartTag, Token};
use crate::template_render::compile_html;
use crate::template_role::TemplateRole;
use crate::template_types::{ElementRegistry, Template, forbidden_element};
use crate::validate_templates::ParentBranches;
use crate::{links, template_compile, template_props};

#[derive(Default)]
pub(crate) struct Validation {
    pub(crate) issues: Vec<Issue>,
    pub(crate) warnings: Vec<Warning>,
    pub(crate) components: BTreeSet<String>,
    pub(crate) computed_tag_name: bool,
    pub(crate) links: Vec<links::Target>,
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
    let mut result = Validation::default();
    let analysis = engine.compile_for_discovery(
        name,
        &template.body,
        schema,
        compile_html(template, &|name| registry.contains_key(name)),
        |view, branches| {
            result = branches
                .map(|branches| validate_markup(template, view, branches, role, registry, failed))
                .unwrap_or_default();
            result.links = links::html(template, view, role, registry);
            template_compile::ignored_template_values(template, view, !role.entry_body())
        },
    );
    let analysis = match analysis {
        Ok(analysis) => analysis,
        Err(error) => {
            result
                .issues
                .extend(template_compile::issues(template, role, error));
            return result;
        }
    };
    result.components.extend(
        analysis
            .component_names
            .iter()
            .filter_map(|name| registry.get(name).map(|component| component.path.clone())),
    );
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
    view: &MarkupView<'_>,
    branch_view: &str,
    role: TemplateRole<'_>,
    registry: &ElementRegistry,
    failed: &BTreeSet<String>,
) -> Validation {
    let mut checker = Checker {
        template,
        view,
        role,
        registry,
        failed,
        stack: Vec::new(),
        branches: ParentBranches::new(&template.body, branch_view),
        result: Validation::default(),
    };
    let mut warned_attributes = BTreeSet::new();
    for (parsed, printed_name) in template_compile::presence_tokens(template, view) {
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
                checker.start(tag, printed_name);
            }
            Token::EndTag(tag) => {
                checker
                    .branches
                    .advance(view.authored_offset(tag.span.start), &mut checker.stack);
                let name = if !view.literal_tag_name(tag.span.start + 2, tag.name.len()) {
                    "".into()
                } else {
                    String::from_utf8_lossy(&tag.name)
                };
                if let Some(index) = checker.stack.iter().rposition(|entry| entry == &name) {
                    checker.stack.truncate(index);
                }
            }
            Token::String(text) => checker.text(&text),
            _ => {}
        }
    }
    checker.result
}

struct Checker<'a> {
    template: &'a Template,
    view: &'a MarkupView<'a>,
    role: TemplateRole<'a>,
    registry: &'a ElementRegistry,
    failed: &'a BTreeSet<String>,
    stack: Vec<String>,
    branches: ParentBranches,
    result: Validation,
}

impl Checker<'_> {
    fn fail(&mut self, code: Code, message: impl Into<MessageText>, offset: usize) {
        let location = self
            .role
            .compile_location(self.template, self.view.authored_offset(offset));
        self.result
            .issues
            .push(Issue::new(code, message).at(location));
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
    /// One HTML text token can span several arms after template tags are blanked.
    fn text(&mut self, text: &Spanned) {
        let value = String::from_utf8_lossy(&text.value);
        let mut start = text.span.start;
        let mut checked = false;
        for (index, _) in value.char_indices().filter(|(_, ch)| !ch.is_whitespace()) {
            let offset = text.source_offset(index);
            if self
                .branches
                .advance(self.view.authored_offset(offset), &mut self.stack)
            {
                start = offset;
                checked = false;
            }
            if !checked && self.view.is_literal(offset..offset + 1) {
                self.slot_content("children", start);
                if !self
                    .branches
                    .pending_through(self.view.authored_offset(text.source_map.span.end))
                {
                    break;
                }
                checked = true;
            }
        }
    }
    fn start(&mut self, tag: StartTag, printed_name: bool) {
        self.branches
            .advance(self.view.authored_offset(tag.span.start), &mut self.stack);
        let name = String::from_utf8_lossy(&tag.name).into_owned();
        let tag_name = self
            .view
            .tag_name(tag.span.start + 1, &name, tag.name.len());
        let literal = tag_name.is_literal();
        self.result.computed_tag_name |= !literal;
        let component = tag_name.component(|name| self.registry.get(name));
        let issue = if !literal && tag_name.is_custom_element() {
            Some(TagName::COMPUTED_ELEMENT.into())
        } else if !literal || !self.role.check_elements() {
            None
        } else if forbidden_element(&tag.name, self.template.html().shape()) {
            Some(MessageText::from(fixed!("forbidden element ")).input(&name))
        } else if tag_name.is_custom_element() && component.is_none() {
            Some(MessageText::from(fixed!("unknown element ")).input(&name))
        } else {
            None
        };
        if let Some(message) = issue {
            self.fail(Code::HtmlElement, message, tag.span.start);
        }
        if let Some(slot_name) = self.literal_slot(&tag, b"slot", printed_name) {
            self.slot_content(&slot_name, tag.span.start);
        }
        if literal
            && name == "slot"
            && let Some(slot) = self.literal_slot(&tag, b"name", printed_name)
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
                    .any(|name| matches!(name.as_str(), "td" | "th" | "caption" | ""))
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

    fn literal_slot(&self, tag: &StartTag, attribute: &[u8], printed_name: bool) -> Option<String> {
        let Some(value) = tag.attributes.get(attribute) else {
            return (!printed_name).then(|| "children".into());
        };
        let span = value.source_map.span;
        self.view
            .is_literal(span.start..span.end)
            .then(|| String::from_utf8_lossy(&value.value).into_owned())
    }
}
