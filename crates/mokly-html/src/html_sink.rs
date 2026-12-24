//! HTML5 tree sink over the package-owned parser arena.

use std::borrow::Cow;
use std::mem;

use html5ever::tendril::StrTendril;
use html5ever::tree_builder::{ElementFlags, NodeOrText, QuirksMode, TreeSink};
use html5ever::{Attribute, ExpandedName, QualName};
use mokly_catalogue::html_driver::DriverSink;
use mokly_catalogue::html_tokens::{StartTag, Token, reserved_navigation_attribute};
use mokly_catalogue::template_types::ignore_attribute_allowed;

use crate::attribute_handles;
use crate::html_arena::{Arena, Handle};
use crate::parse_result::ParseRepair;
use crate::tree::{self, Element, Node};

impl DriverSink for Arena<'_> {
    fn before_token(&self, token: &Token) {
        if self.rendered.is_some() {
            self.token_offset.set(token_offset(token));
        }
        if let Token::StartTag(tag) = token {
            self.start_tag(&tag.name, tag.span.start);
        }
    }

    fn prepare_attributes(&self, tag: &StartTag, attributes: &mut [Attribute]) {
        let original = self.repaired_element(tag.span.start);
        if self.rendered.is_none() && original.is_none() {
            return;
        }
        for attribute in attributes {
            let name = attribute.name.local.as_ref();
            let value = if let Some(rendered) = &self.rendered {
                tag.attributes.get(name.as_bytes()).and_then(|source| {
                    attribute_handles::mark(
                        &rendered.body.handles,
                        &attribute.value,
                        source.source_offset(0),
                    )
                })
            } else {
                original.and_then(|element| {
                    element
                        .attribute_handles
                        .mark_reparsed(name, &attribute.value)
                })
            };
            if let Some(value) = value {
                attribute.value = value.into();
            }
        }
    }

    fn after_token(&self) {
        self.finish_active_source();
    }

    fn before_eof(&self, offset: usize) {
        self.token_offset.set(offset);
    }
}

impl TreeSink for Arena<'_> {
    type Handle = Handle;
    type Output = Vec<Node>;
    type ElemName<'a>
        = ExpandedName<'a>
    where
        Self: 'a;

    fn finish(self) -> Self::Output {
        self.output()
    }
    fn parse_error(&self, message: Cow<'static, str>) {
        if let Some(repairs) = self.repairs {
            repairs.borrow_mut().push(ParseRepair {
                location: self
                    .rendered
                    .map(|source| source.location(self.token_offset.get())),
                message,
            });
        } else {
            tracing::trace!(%message, "HTML5 tree repair");
        }
    }
    fn get_document(&self) -> Handle {
        Handle::anonymous(0)
    }
    fn elem_name<'a>(&'a self, target: &'a Handle) -> ExpandedName<'a> {
        target.name.expanded()
    }

    fn create_element(&self, name: QualName, attrs: Vec<Attribute>, flags: ElementFlags) -> Handle {
        let mut element = Element {
            style_owners: None,
            style_attribution: None,
            origin: None,
            navigation: None,
            source: None,
            link_control_source: None,
            name: name.local.to_string(),
            namespace: name.ns.to_string(),
            attributes: Vec::with_capacity(attrs.len()),
            attribute_handles: Default::default(),
            children: Vec::new(),
        };
        for value in attrs.into_iter().map(attribute) {
            if !self.filters_authored_attributes() || keep_attribute(&element.name, &value) {
                push_attribute(&mut element, value);
            }
        }
        let handle = self.create(Some(Node::Element(element)), Some(name));
        self.record_active_candidate(&handle);
        let template = flags.template.then(|| self.create(None, None));
        let mut entries = self.entries.borrow_mut();
        entries[handle.index].template = template;
        entries[handle.index].integration = flags.mathml_annotation_xml_integration_point;
        handle
    }
    fn create_comment(&self, text: StrTendril) -> Handle {
        self.create(Some(Node::Comment(text.to_string())), None)
    }
    fn create_pi(&self, _target: StrTendril, _data: StrTendril) -> Handle {
        self.create(None, None)
    }
    fn append(&self, parent: &Handle, child: NodeOrText<Handle>) {
        let child = self.child(child);
        self.insert(parent, None, child);
    }
    fn append_based_on_parent_node(
        &self,
        element: &Handle,
        previous: &Handle,
        child: NodeOrText<Handle>,
    ) {
        let parent = self.entries.borrow()[element.index].parent.clone();
        let child = self.child(child);
        match parent {
            Some(parent) => self.insert(&parent, Some(element), child),
            None => self.insert(previous, None, child),
        }
    }
    fn append_doctype_to_document(
        &self,
        name: StrTendril,
        _public: StrTendril,
        _system: StrTendril,
    ) {
        let child = self.create(Some(Node::Doctype(name.to_string())), None);
        self.insert(&Handle::anonymous(0), None, child);
    }
    fn get_template_contents(&self, target: &Handle) -> Handle {
        self.entries.borrow()[target.index]
            .template
            .clone()
            .unwrap_or_else(|| target.clone())
    }
    fn same_node(&self, first: &Handle, second: &Handle) -> bool {
        first.index == second.index
    }
    fn set_quirks_mode(&self, _mode: QuirksMode) {}
    fn append_before_sibling(&self, sibling: &Handle, child: NodeOrText<Handle>) {
        let parent = self.entries.borrow()[sibling.index].parent.clone();
        if let Some(parent) = parent {
            let child = self.child(child);
            self.insert(&parent, Some(sibling), child);
        }
    }
    fn add_attrs_if_missing(&self, target: &Handle, attrs: Vec<Attribute>) {
        if let Some(Node::Element(element)) = &mut self.entries.borrow_mut()[target.index].node {
            for value in attrs.into_iter().map(attribute) {
                if (!self.filters_authored_attributes() || keep_attribute(&element.name, &value))
                    && !element
                        .attributes
                        .iter()
                        .any(|known| known.name == value.name)
                {
                    push_attribute(element, value);
                }
            }
        }
    }
    fn remove_from_parent(&self, target: &Handle) {
        Self::detach(&mut self.entries.borrow_mut(), target);
    }
    fn reparent_children(&self, node: &Handle, parent: &Handle) {
        let children = mem::take(&mut self.entries.borrow_mut()[node.index].children);
        for child in children {
            self.insert(parent, None, child);
        }
    }
    fn is_mathml_annotation_xml_integration_point(&self, handle: &Handle) -> bool {
        self.entries.borrow()[handle.index].integration
    }
}

fn token_offset(token: &Token) -> usize {
    match token {
        Token::StartTag(tag) => tag.span.start,
        Token::EndTag(tag) => tag.span.start,
        Token::String(text) => text
            .value
            .iter()
            .position(|byte| !matches!(byte, b' ' | b'\t' | b'\r' | b'\n' | b'\x0c'))
            .map_or(text.span.start, |offset| text.source_offset(offset)),
        Token::Comment(comment) => comment.span.start,
        Token::Doctype(doctype) => doctype.span.start,
        Token::Error(error) => error.span.start,
    }
}

impl Arena<'_> {
    fn child(&self, child: NodeOrText<Handle>) -> Handle {
        match child {
            NodeOrText::AppendNode(node) => node,
            NodeOrText::AppendText(text) => self.create(Some(Node::Text(text.to_string())), None),
        }
    }
}

fn attribute(value: Attribute) -> tree::Attribute {
    tree::Attribute {
        name: match value.name.prefix.as_ref() {
            Some(prefix) if !prefix.is_empty() => format!("{prefix}:{}", value.name.local),
            _ => value.name.local.to_string(),
        },
        value: value.value.to_string(),
    }
}

fn push_attribute(element: &mut Element, mut value: tree::Attribute) {
    element.attribute_handles.restore_text(&mut value);
    element.attributes.push(value);
}

/// Reserved fields stay visible to output validation; ordinary unknown fields never enter the tree.
fn keep_attribute(element: &str, attribute: &tree::Attribute) -> bool {
    ignore_attribute_allowed(element, &attribute.name)
        || reserved_navigation_attribute(attribute.name.as_bytes())
}
