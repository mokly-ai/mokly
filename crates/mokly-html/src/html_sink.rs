//! HTML5 tree sink over the package-owned parser arena.

use std::borrow::Cow;
use std::mem;
use std::ops::RangeInclusive;

use html5ever::tendril::StrTendril;
use html5ever::tree_builder::{ElementFlags, NodeOrText, QuirksMode, TreeSink};
use html5ever::{Attribute, ExpandedName, QualName};
use mokly_catalogue::html_driver::DriverSink;
use mokly_catalogue::html_tokens::{Token, reserved_navigation_attribute};
use mokly_catalogue::template_types::ignore_attribute_allowed;

use crate::html_arena::{Arena, Entry, Handle};
use crate::normalization;
use crate::tree::{self, Element, Node};

impl DriverSink for Arena {
    fn before_token(&self, token: &Token) {
        if let Token::StartTag(tag) = token {
            self.start_tag(&tag.name, tag.span.start);
        }
    }

    fn after_token(&self) {
        self.finish_active_source();
    }
}

impl TreeSink for Arena {
    type Handle = Handle;
    type Output = Vec<Node>;
    type ElemName<'a> = ExpandedName<'a>;

    fn finish(self) -> Self::Output {
        self.output()
    }
    fn parse_error(&self, message: Cow<'static, str>) {
        tracing::trace!(%message, "HTML5 tree repair");
    }
    fn get_document(&self) -> Handle {
        Handle::anonymous(0)
    }
    fn elem_name<'a>(&'a self, target: &'a Handle) -> ExpandedName<'a> {
        target.name.expanded()
    }

    fn create_element(&self, name: QualName, attrs: Vec<Attribute>, flags: ElementFlags) -> Handle {
        let attributes: Vec<_> = attrs.into_iter().map(attribute).collect();
        let node = Node::Element(Element {
            style_owners: None,
            style_attribution: None,
            origin: None,
            navigation: None,
            source: None,
            link_control_source: None,
            name: name.local.to_string(),
            namespace: name.ns.to_string(),
            attributes: attributes
                .into_iter()
                .filter(|value| {
                    !self.filters_authored_attributes()
                        || keep_attribute(name.local.as_ref(), value)
                })
                .collect(),
            children: Vec::new(),
        });
        let handle = self.create(Some(node), Some(name));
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
                    element.attributes.push(value);
                }
            }
        }
    }
    fn remove_from_parent(&self, target: &Handle) {
        Self::detach(&mut self.entries.borrow_mut(), target);
    }
    fn reparent_children(&self, node: &Handle, parent: &Handle) {
        let moved = {
            let mut entries = self.entries.borrow_mut();
            let children = mem::take(&mut entries[node.index].children);
            let host = shadow_range(&entries, &children, entries[node.index].shadow_root);
            let mut kept = Vec::new();
            let mut moved = Vec::new();
            for (index, child) in children.into_iter().enumerate() {
                let text = matches!(entries[child.index].node, Some(Node::Text(_)));
                if !text && host.as_ref().is_some_and(|host| host.contains(&index)) {
                    kept.push(child);
                } else {
                    entries[child.index].parent = None;
                    moved.push(child);
                }
            }
            entries[node.index].children = kept;
            moved
        };
        for child in moved {
            self.insert(parent, None, child);
        }
    }
    /// Keep the template as a child that stays on its host, where a browser attaches its shadow root.
    fn attach_declarative_shadow(
        &self,
        host: &Handle,
        template: &Handle,
        _attributes: &[Attribute],
    ) -> bool {
        if !accepts_shadow_root(host.name.local.as_ref())
            || self.entries.borrow()[host.index].shadow_root.is_some()
        {
            return false;
        }
        self.insert(host, None, template.clone());
        self.entries.borrow_mut()[host.index].shadow_root = Some(template.index);
        true
    }
    fn is_mathml_annotation_xml_integration_point(&self, handle: &Handle) -> bool {
        self.entries.borrow()[handle.index].integration
    }
}

impl Arena {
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

/// Reserved fields stay visible to output validation; ordinary unknown fields never enter the tree.
fn keep_attribute(element: &str, attribute: &tree::Attribute) -> bool {
    ignore_attribute_allowed(element, &attribute.name)
        || reserved_navigation_attribute(attribute.name.as_bytes())
}

/// Whether the HTML standard lets this built-in element host a shadow root.
/// Custom elements can also be hosts, but the parser never moves their children away.
/// The parser attaches a template only to an HTML element, so the name is enough.
fn accepts_shadow_root(name: &str) -> bool {
    matches!(
        name,
        "article"
            | "aside"
            | "blockquote"
            | "body"
            | "div"
            | "footer"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "header"
            | "main"
            | "nav"
            | "p"
            | "section"
            | "span"
    )
}

/// The children from the first to the last that stays on a shadow host: its shadow template, and
/// the repair markers of each region around it that holds no other content than white space.
fn shadow_range(
    entries: &[Entry],
    children: &[Handle],
    shadow_root: Option<usize>,
) -> Option<RangeInclusive<usize>> {
    let shadow_root = shadow_root?;
    let template = children
        .iter()
        .position(|child| child.index == shadow_root)?;
    let children = children.iter().enumerate();
    let starts = enclosing_markers(entries, children.clone().take(template).rev(), true);
    let ends = enclosing_markers(entries, children.skip(template + 1), false);
    let region = starts
        .iter()
        .zip(&ends)
        .take_while(|((_, start), (_, end))| start == end)
        .last();
    Some(
        region.map_or(template..=template, |((first, _), (last, _))| {
            *first..=*last
        }),
    )
}

/// The markers on one side of the shadow template whose regions can hold it, up to the first
/// other content. An empty region beside the template closes before it, so it does not count.
fn enclosing_markers<'a>(
    entries: &'a [Entry],
    children: impl Iterator<Item = (usize, &'a Handle)>,
    opening: bool,
) -> Vec<(usize, &'a str)> {
    let mut found = Vec::new();
    let mut empty = 0_usize;
    for (index, child) in children {
        let node = entries[child.index].node.as_ref();
        if matches!(node, Some(Node::Text(text)) if text.trim_ascii().is_empty()) {
            continue;
        }
        let Some((id, start)) = node.and_then(normalization::marker) else {
            break;
        };
        if start != opening {
            empty += 1;
        } else if empty > 0 {
            empty -= 1;
        } else {
            found.push((index, id));
        }
    }
    found
}
