//! Preserve node metadata through browser repair without recursive tree conversion.

use std::collections::BTreeSet;
use std::mem;
use std::vec::IntoIter;

use crate::foreign_content::Namespace;
use crate::normalization::{ATTRIBUTE, Metadata, Placement, Repair};
use crate::noscript_holders::{Holders, WRAPPED};
use crate::noscript_tags::{Closers, End, Tag};
use crate::published_nodes::{publishes_marker, writes_bytes};
use crate::text_mode::{TextMode, Token};
use crate::tree::Node;

enum Finish {
    Root,
    Element {
        node: Box<Node>,
        token: Option<Token>,
        written: bool,
        wrapper: Option<Token>,
    },
    Region(Box<Node>),
}

struct Frame {
    parent: String,
    parent_name: String,
    owner: Option<String>,
    remaining: IntoIter<Node>,
    /// Number of nodes after the last one with published content.
    unwritten: usize,
    output: Vec<Node>,
    finish: Finish,
    closers: Closers,
    holders: Holders,
    /// Number of the nearest unclosed HTML noscript. Its wrapper can keep its content inside.
    fallback: Option<usize>,
}

impl Frame {
    /// The enclosing ends that follow the current node before any later published content.
    fn following(&self, mode: &TextMode) -> (Closers, Holders) {
        if mode.inside_noscript() && !mode.plaintext() && self.remaining.len() <= self.unwritten {
            (self.closers, self.holders)
        } else {
            Default::default()
        }
    }
}

fn unwritten(nodes: &[Node]) -> usize {
    nodes
        .iter()
        .rev()
        .take_while(|node| !writes_bytes(node))
        .count()
}

#[cfg(test)]
pub(crate) fn annotate(nodes: Vec<Node>, repair: &mut Repair) -> Vec<Node> {
    annotate_with_choices(nodes, repair, true, &BTreeSet::new())
}

/// Annotate a fresh tree with the choices that an earlier parse of it needs: plaintext
/// prediction, and the identities of the nested noscript elements that get a wrapper.
pub(crate) fn annotate_with_choices(
    nodes: Vec<Node>,
    repair: &mut Repair,
    allow_plaintext: bool,
    wrapped: &BTreeSet<String>,
) -> Vec<Node> {
    let mut frames = vec![Frame {
        parent: "document".into(),
        parent_name: "document".into(),
        owner: None,
        unwritten: unwritten(&nodes),
        remaining: nodes.into_iter(),
        output: Vec::new(),
        finish: Finish::Root,
        closers: Closers::default(),
        holders: Holders::default(),
        fallback: None,
    }];
    let mut mode = if allow_plaintext {
        TextMode::default()
    } else {
        TextMode::without_plaintext()
    };
    while let Some(frame) = frames.last_mut() {
        if let Some(mut node) = frame.remaining.next() {
            match &mut node {
                Node::Region { region, children } => {
                    let id = repair.regions.len().to_string();
                    repair.regions.insert(
                        id.clone(),
                        Placement {
                            region: region.clone(),
                            parent: frame.parent.clone(),
                            parent_name: frame.parent_name.clone(),
                            enclosing: frame.owner.clone(),
                        },
                    );
                    region.id.clone_from(&id);
                    let (closers, holders) = if publishes_marker(region) {
                        Default::default()
                    } else {
                        frame.following(&mode)
                    };
                    let nested = Frame {
                        parent: frame.parent.clone(),
                        parent_name: frame.parent_name.clone(),
                        owner: Some(id),
                        unwritten: unwritten(children),
                        remaining: mem::take(children).into_iter(),
                        output: Vec::new(),
                        closers,
                        holders,
                        fallback: frame.fallback,
                        finish: Finish::Region(Box::new(node)),
                    };
                    frames.push(nested);
                }
                Node::Element(element) => {
                    let number = repair.elements.len();
                    let id = if mode.plaintext() {
                        frame.parent.clone()
                    } else {
                        let mut id = number.to_string();
                        if element.name.eq_ignore_ascii_case("noscript") && wrapped.contains(&id) {
                            id.push_str(WRAPPED);
                        }
                        let previous = element.take(ATTRIBUTE);
                        repair.elements.insert(
                            id.clone(),
                            Metadata {
                                style_owners: element.style_owners.take(),
                                style_attribution: element.style_attribution.take(),
                                origin: element.origin.take(),
                                navigation: element.navigation.take(),
                                source: element.source.take(),
                                previous,
                                parent: frame.parent.clone(),
                                owner: frame.owner.clone(),
                                fallback: frame.fallback,
                            },
                        );
                        element.set(ATTRIBUTE, &id);
                        id
                    };
                    let inside_noscript = mode.inside_noscript() && !mode.plaintext();
                    let (mut closers, mut holders) = frame.following(&mode);
                    let tag = Tag::for_element(element, &mode, closers, true);
                    let namespace = mode.namespace_for("noscript");
                    let mut fallback = frame.fallback;
                    if tag.end == End::Omitted
                        && let Some(holder) = holders.first(namespace)
                    {
                        repair.unclosed.insert(id.clone(), holder);
                        if namespace == Namespace::Html {
                            fallback = Some(number);
                        }
                    }
                    let wrapper = tag.open_wrapper(element, &mut mode, &mut closers);
                    if let Some(wrapper) = &wrapper {
                        let own = wrapper.closers(&mode);
                        holders = holders.before(own, closers, "", number, &mut repair.holders);
                    }
                    let token = mode.enter(element, None);
                    let token = if tag.closes_at_start(element) {
                        mode.leave(token, tag.name, false, |_| {});
                        None
                    } else {
                        if inside_noscript {
                            let in_template = mode.in_html_template();
                            closers = closers.before(&tag, token.namespace, in_template);
                            let own = Closers::default().before(&tag, token.namespace, in_template);
                            holders =
                                holders.before(own, closers, tag.name, number, &mut repair.holders);
                        }
                        Some(token)
                    };
                    let written = tag.end == End::Written;
                    let nested = Frame {
                        parent: id,
                        parent_name: element.name.clone(),
                        owner: frame.owner.clone(),
                        unwritten: unwritten(&element.children),
                        remaining: mem::take(&mut element.children).into_iter(),
                        output: Vec::new(),
                        finish: Finish::Element {
                            node: Box::new(node),
                            token,
                            written,
                            wrapper: wrapper.map(|wrapper| wrapper.token),
                        },
                        closers,
                        holders,
                        fallback,
                    };
                    frames.push(nested);
                }
                _ => frame.output.push(node),
            }
            continue;
        }
        if let Some(frame) = frames.pop() {
            let result = match frame.finish {
                Finish::Root => return frame.output,
                Finish::Element {
                    mut node,
                    token,
                    written,
                    wrapper,
                } => {
                    if let Some(token) = token
                        && let Node::Element(element) = node.as_ref()
                    {
                        mode.leave(token, &element.name, written, |_| {});
                    }
                    if let Some(wrapper) = wrapper {
                        mode.close_wrapper(wrapper);
                    }
                    if let Some(children) = node.children_mut() {
                        *children = frame.output;
                    }
                    *node
                }
                Finish::Region(mut node) => {
                    if let Some(children) = node.children_mut() {
                        *children = frame.output;
                    }
                    *node
                }
            };
            if let Some(parent) = frames.last_mut() {
                parent.output.push(result);
            }
        }
    }
    Vec::new()
}
