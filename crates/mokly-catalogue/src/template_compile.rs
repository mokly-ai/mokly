//! Authored attributes and diagnostic locations at the template compile boundary.

use std::borrow::Cow;
use std::cell::RefCell;
use std::ops::Range;

use html5ever::tendril::StrTendril;
use html5ever::tree_builder::{ElementFlags, NodeOrText, QuirksMode, TreeSink};
use html5ever::{Attribute, ExpandedName, QualName, ns};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_template::error::{ForbiddenKind, TemplateError};
use mokly_template::html_layout::{HtmlLayout, TextElement, TextMode};
use mokly_template::markup::MarkupView;

use crate::diagnostic::{Code, Issue};
use crate::html_driver::{self, DriverSink};
use crate::html_input::{DeliveredHtml, HtmlShape};
use crate::html_recording_sink::{RecordedHandle, RecordingSink};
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

/// Check authored attributes after dropping placeholder names from the tokenization view.
pub(crate) fn presence_tokens<'a>(
    template: &Template,
    view: &'a MarkupView<'_>,
) -> impl Iterator<Item = (ParsedToken, bool)> + use<'a> {
    tokens(template, view.text()).map(|mut parsed| {
        let mut printed_name = false;
        if let Token::StartTag(tag) = &mut parsed.token {
            tag.attributes.retain(|name, value| {
                let literal = view.is_literal(value.span.start..value.span.start + name.len());
                printed_name |= !literal;
                literal
            });
        }
        (html_tokens::normalize(parsed.token, true), printed_name)
    })
}

pub(crate) fn ignored_template_values(
    template: &Template,
    view: &MarkupView<'_>,
    saved_slot: bool,
) -> Vec<Range<usize>> {
    if !view
        .text()
        .as_bytes()
        .windows(b"mokly-ignore".len())
        .any(|part| part.eq_ignore_ascii_case(b"mokly-ignore"))
    {
        return Vec::new();
    }
    let mut ignored = Vec::new();
    for parsed in tokens(template, view.text()) {
        let Token::StartTag(tag) = parsed.token else {
            continue;
        };
        let element = String::from_utf8_lossy(&tag.name);
        for (name, value) in tag.attributes {
            let reads_value = ignore_attribute_allowed(&element, &String::from_utf8_lossy(&name))
                || (saved_slot
                    && element == "mokly-ignore"
                    && reserved_navigation_attribute(&name));
            if view.is_literal(value.span.start..value.span.start + name.len()) && !reads_value {
                let span = value.source_map.span;
                let range = view.authored_range(span.start..span.end);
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

pub(crate) fn layout(text: &str, shape: HtmlShape) -> HtmlLayout {
    html_driver::drive(
        text,
        shape,
        LayoutSink {
            records: RecordingSink::new(false),
            layout: RefCell::new(HtmlLayout::default()),
            current: RefCell::new(None),
            active: RefCell::new(None),
            end: text.len(),
        },
    )
}

struct LayoutSink {
    records: RecordingSink,
    layout: RefCell<HtmlLayout>,
    current: RefCell<Option<(Vec<u8>, Range<usize>)>>,
    active: RefCell<Option<(Vec<u8>, TextElement)>>,
    end: usize,
}

impl DriverSink for LayoutSink {
    fn before_token(&self, token: &Token) {
        let mut layout = self.layout.borrow_mut();
        match token {
            Token::StartTag(tag) => {
                let range = tag.span.start..tag.span.end;
                layout.start_tags.push(range.clone());
                if TextMode::for_html_element(&tag.name).is_some() {
                    *self.current.borrow_mut() = Some((tag.name.clone(), range));
                }
            }
            Token::EndTag(tag) => {
                layout.end_tags.push(tag.span.start..tag.span.end);
                let mut active = self.active.borrow_mut();
                if active.as_ref().is_some_and(|(name, _)| *name == tag.name)
                    && let Some((_, mut element)) = active.take()
                {
                    element.text_end = tag.span.start;
                    layout.text_elements.push(element);
                }
            }
            Token::Comment(comment) => layout.comments.push(comment.span.start..comment.span.end),
            _ => {}
        }
    }

    fn after_token(&self) {
        self.current.borrow_mut().take();
    }
}

impl TreeSink for LayoutSink {
    type Handle = RecordedHandle;
    type Output = HtmlLayout;
    type ElemName<'a> = ExpandedName<'a>;

    fn finish(self) -> Self::Output {
        let mut layout = self.layout.into_inner();
        if let Some((_, element)) = self.active.into_inner() {
            layout.text_elements.push(element);
        }
        layout
    }

    fn parse_error(&self, _message: Cow<'static, str>) {}

    fn get_document(&self) -> Self::Handle {
        self.records.get_document()
    }

    fn elem_name<'a>(&'a self, target: &'a Self::Handle) -> Self::ElemName<'a> {
        self.records.elem_name(target)
    }

    fn create_element(
        &self,
        name: QualName,
        attrs: Vec<Attribute>,
        flags: ElementFlags,
    ) -> Self::Handle {
        if name.ns == ns!(html)
            && let Some((authored_name, opening)) = self.current.borrow().as_ref()
            && authored_name == name.local.as_bytes()
            && let Some(mode) = TextMode::for_html_element(authored_name)
        {
            *self.active.borrow_mut() = Some((
                authored_name.clone(),
                TextElement {
                    opening: opening.clone(),
                    text_end: self.end,
                    mode,
                },
            ));
        }
        self.records.create_element(name, attrs, flags)
    }

    fn create_comment(&self, text: StrTendril) -> Self::Handle {
        self.records.create_comment(text)
    }

    fn create_pi(&self, target: StrTendril, data: StrTendril) -> Self::Handle {
        self.records.create_pi(target, data)
    }

    fn append(&self, _parent: &Self::Handle, _child: NodeOrText<Self::Handle>) {}

    fn append_based_on_parent_node(
        &self,
        _element: &Self::Handle,
        _previous: &Self::Handle,
        _child: NodeOrText<Self::Handle>,
    ) {
    }

    fn append_doctype_to_document(
        &self,
        _name: StrTendril,
        _public: StrTendril,
        _system: StrTendril,
    ) {
    }

    fn get_template_contents(&self, target: &Self::Handle) -> Self::Handle {
        self.records.get_template_contents(target)
    }

    fn same_node(&self, first: &Self::Handle, second: &Self::Handle) -> bool {
        self.records.same_node(first, second)
    }

    fn set_quirks_mode(&self, _mode: QuirksMode) {}

    fn append_before_sibling(&self, _sibling: &Self::Handle, _child: NodeOrText<Self::Handle>) {}

    fn add_attrs_if_missing(&self, _target: &Self::Handle, _attrs: Vec<Attribute>) {}

    fn remove_from_parent(&self, _target: &Self::Handle) {}

    fn reparent_children(&self, _node: &Self::Handle, _parent: &Self::Handle) {}

    fn is_mathml_annotation_xml_integration_point(&self, handle: &Self::Handle) -> bool {
        self.records
            .is_mathml_annotation_xml_integration_point(handle)
    }
}
