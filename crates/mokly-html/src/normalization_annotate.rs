//! Preserve node metadata through browser repair without recursive tree conversion.

use std::mem;
use std::vec::IntoIter;

use crate::normalization::{ATTRIBUTE, Metadata, PREFIX, Placement, Repair};
use crate::noscript_tags::{Closers, End, Tag, writes_annotated_bytes};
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
    Region(String),
}

struct Frame {
    parent: String,
    parent_name: String,
    owner: Option<String>,
    remaining: IntoIter<Node>,
    output: Vec<Node>,
    finish: Finish,
    closers: Closers,
}

pub(crate) fn annotate(nodes: Vec<Node>, repair: &mut Repair) -> Vec<Node> {
    annotate_with_plaintext(nodes, repair, true)
}

/// Annotate a fresh tree while optionally disabling plaintext prediction.
pub(crate) fn annotate_with_plaintext(
    nodes: Vec<Node>,
    repair: &mut Repair,
    allow_plaintext: bool,
) -> Vec<Node> {
    let mut frames = vec![Frame {
        parent: "document".into(),
        parent_name: "document".into(),
        owner: None,
        remaining: nodes.into_iter(),
        output: Vec::new(),
        finish: Finish::Root,
        closers: Closers::default(),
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
                    frame
                        .output
                        .push(Node::Comment(format!("{PREFIX}{id}:start")));
                    let nested = Frame {
                        parent: frame.parent.clone(),
                        parent_name: frame.parent_name.clone(),
                        owner: Some(id.clone()),
                        remaining: mem::take(children).into_iter(),
                        output: Vec::new(),
                        finish: Finish::Region(id),
                        closers: Closers::default(),
                    };
                    frames.push(nested);
                }
                Node::Element(element) => {
                    let id = if mode.plaintext() {
                        frame.parent.clone()
                    } else {
                        let id = repair.elements.len().to_string();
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
                            },
                        );
                        element.set(ATTRIBUTE, &id);
                        id
                    };
                    let inside_noscript = mode.inside_noscript() && !mode.plaintext();
                    let mut closers = if inside_noscript
                        && !frame
                            .remaining
                            .as_slice()
                            .iter()
                            .any(writes_annotated_bytes)
                    {
                        frame.closers
                    } else {
                        Closers::default()
                    };
                    let tag = Tag::for_element(element, &mode, closers, true);
                    let wrapper = tag.open_wrapper(element, &mut mode, &mut closers);
                    let token = mode.enter(element, None);
                    let token = if tag.closes_at_start(element) {
                        mode.leave(token, tag.name, false, |_| {});
                        None
                    } else {
                        if inside_noscript {
                            closers =
                                closers.before(&tag, token.namespace, mode.in_html_template());
                        }
                        Some(token)
                    };
                    let written = tag.end == End::Written;
                    let nested = Frame {
                        parent: id,
                        parent_name: element.name.clone(),
                        owner: frame.owner.clone(),
                        remaining: mem::take(&mut element.children).into_iter(),
                        output: Vec::new(),
                        finish: Finish::Element {
                            node: Box::new(node),
                            token,
                            written,
                            wrapper: wrapper.map(|wrapper| wrapper.token),
                        },
                        closers,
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
                    vec![*node]
                }
                Finish::Region(id) => {
                    let mut children = frame.output;
                    children.push(Node::Comment(format!("{PREFIX}{id}:end")));
                    children
                }
            };
            if let Some(parent) = frames.last_mut() {
                parent.output.extend(result);
            }
        }
    }
    Vec::new()
}
