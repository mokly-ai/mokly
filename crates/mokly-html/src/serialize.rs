//! Deterministic document bytes and frame probe markers with an explicit traversal stack.

use crate::normalization::{ATTRIBUTE, NOSCRIPT_WRAPPER_MARK};
use crate::normalized_regions::REGION_MARKER;
use crate::noscript_tags::{Closers, End, Tag, write_end};
use crate::published_nodes::{publishes_marker, writes_bytes};
use crate::text_mode::{TextMode, Token};
use crate::tree::{Node, Region, RegionKind};

enum Step<'a> {
    Node(&'a Node, bool),
    ElementEnd(Tag<'a>, bool, Token, Closers),
    WrapperEnd(Token, Closers),
    RegionEnd(&'a Region, Option<&'static str>, bool),
}

/// Serialize an owned tree, writing markers only for instance and slot regions.
pub fn html(nodes: &[Node]) -> String {
    document_with_options(nodes, false, None).html
}

/// Internal serialization evidence for the normalization parse.
pub(crate) struct Serialized {
    /// Bytes for the next parser pass.
    pub(crate) html: String,
    /// Repair identity of the element that activated predicted plaintext mode.
    pub(crate) plaintext: Option<PlaintextStart>,
    /// Repair identities and names of elements whose contents were written raw.
    pub(crate) raw_text: Vec<RawTextStart>,
}

/// Predicted activation point, before any subsequent raw text is written.
pub(crate) struct PlaintextStart {
    /// Private repair identity attached to the predicted element.
    pub(crate) id: String,
    /// Byte offset immediately after its serialized start tag.
    pub(crate) prefix_end: usize,
}

/// One raw-text element written under the predicted HTML parser context.
pub(crate) struct RawTextStart {
    /// Private repair identity attached to the element.
    pub(crate) id: String,
    /// Serialized element name.
    pub(crate) name: String,
}

/// Serialize a normalization pass with marked generated wrappers and a repair marker for each region.
/// The tag choice reads only the published bytes, so a repair marker changes no tag.
/// A conservative retry escapes all text and disables plaintext prediction.
pub(crate) fn for_normalization(nodes: &[Node], escape_text: bool) -> Serialized {
    document_with_options(nodes, escape_text, Some(NOSCRIPT_WRAPPER_MARK))
}

fn document_with_options(
    nodes: &[Node],
    escape_text: bool,
    wrapper_mark: Option<&'static str>,
) -> Serialized {
    let mut output = String::new();
    let mut plaintext_start = None;
    let mut pending: Vec<_> = nodes
        .iter()
        .rev()
        .map(|node| Step::Node(node, false))
        .collect();
    let mut instances: Vec<(&str, &str)> = Vec::new();
    let mut mode = if escape_text {
        TextMode::without_plaintext()
    } else {
        TextMode::default()
    };
    let mut raw_text_starts = Vec::new();
    while let Some(step) = pending.pop() {
        let (node, raw) = match step {
            Step::Node(node, raw) => (node, raw),
            Step::ElementEnd(tag, entered_plaintext, token, _) => {
                let name = tag.name;
                let written = tag.end == End::Written && mode.plaintext() == entered_plaintext;
                if mode.leave(token, name, written, |name| write_end(name, &mut output)) {
                    if entered_plaintext {
                        mode.write_raw(&format!("</{name}>"), &mut output);
                    } else {
                        write_end(name, &mut output);
                    }
                }
                continue;
            }
            Step::WrapperEnd(token, _) => {
                if let Some(name) = mode.close_wrapper(token) {
                    write_end(name, &mut output);
                }
                continue;
            }
            Step::RegionEnd(region, marker, pushed) => {
                if pushed {
                    instances.pop();
                }
                if !mode.plaintext()
                    && let Some(kind) = marker
                {
                    output.push_str(&format!("<!--mokly-{kind}:end id=\"{}\"-->", region.id));
                }
                continue;
            }
        };
        match node {
            Node::Text(text) if !escape_text && (raw || mode.plaintext()) => {
                mode.write_raw(text, &mut output)
            }
            Node::Text(text) => output.push_str(&escape(text)),
            Node::Comment(text) => mode.write_raw(&format!("<!--{text}-->"), &mut output),
            Node::Doctype(name) => output.push_str(&format!("<!doctype {name}>")),
            Node::Element(element) => {
                let plaintext = mode.plaintext();
                let inside_noscript = mode.inside_noscript() && !plaintext;
                let mut closers = if inside_noscript {
                    following_closers(&pending)
                } else {
                    Closers::default()
                };
                let tag = Tag::for_element(element, &mode, closers, wrapper_mark.is_some());
                if let Some(wrapper) = tag.open_wrapper(element, &mut mode, &mut closers) {
                    wrapper.write_start(&mut output, wrapper_mark);
                    pending.push(Step::WrapperEnd(wrapper.token, closers));
                }
                tag.write_start(element, &mut output, plaintext);
                let token = mode.enter(element, None);
                if !plaintext && mode.plaintext() {
                    plaintext_start = Some(PlaintextStart {
                        id: element.get(ATTRIBUTE).unwrap_or_default().into(),
                        prefix_end: output.len(),
                    });
                }
                if tag.closes_at_start(element) {
                    mode.leave(token, tag.name, false, |_| {});
                } else {
                    let closes = if inside_noscript {
                        closers.before(&tag, token.namespace, mode.in_html_template())
                    } else {
                        Closers::default()
                    };
                    pending.push(Step::ElementEnd(tag, plaintext, token, closes));
                }
                let raw = token.is_html()
                    && raw_text(&element.name)
                    && (element.name != "plaintext" || mode.plaintext());
                if raw && let Some(id) = element.get(ATTRIBUTE) {
                    raw_text_starts.push(RawTextStart {
                        id: id.into(),
                        name: element.name.clone(),
                    });
                }
                pending.extend(
                    element
                        .children
                        .iter()
                        .rev()
                        .map(|node| Step::Node(node, raw)),
                );
            }
            Node::Region { region, children } => {
                let marker = if mode.plaintext() {
                    None
                } else if wrapper_mark.is_some() {
                    Some((REGION_MARKER, String::new()))
                } else {
                    marker(region, &instances)
                };
                if let Some((kind, attributes)) = &marker {
                    output.push_str(&format!(
                        "<!--mokly-{kind}:start id=\"{}\" {attributes}-->",
                        region.id
                    ));
                }
                let pushed = if let RegionKind::Instance { key, .. } = &region.kind {
                    instances.push((key, &region.id));
                    true
                } else {
                    false
                };
                pending.push(Step::RegionEnd(
                    region,
                    marker.map(|(kind, _)| kind),
                    pushed,
                ));
                pending.extend(children.iter().rev().map(|node| Step::Node(node, raw)));
            }
        }
    }
    Serialized {
        html: output,
        plaintext: plaintext_start,
        raw_text: raw_text_starts,
    }
}

/// Enclosing ends can close a child only before any later content is written.
fn following_closers(pending: &[Step<'_>]) -> Closers {
    for step in pending.iter().rev() {
        match step {
            Step::ElementEnd(_, _, _, closes) | Step::WrapperEnd(_, closes) => return *closes,
            Step::Node(node, _) if !writes_bytes(node) => continue,
            Step::RegionEnd(region, ..) if !publishes_marker(region) => continue,
            _ => break,
        }
    }
    Closers::default()
}

/// Escape text or an attribute value exactly once.
pub fn escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn marker(region: &Region, instances: &[(&str, &str)]) -> Option<(&'static str, String)> {
    match &region.kind {
        RegionKind::Instance {
            path,
            key,
            props_key,
            ..
        } => Some((
            "instance",
            format!(
                "path=\"{}\" instance=\"{key}\" props=\"{props_key}\"",
                escape(path)
            ),
        )),
        RegionKind::Slot {
            name, instance_key, ..
        } => {
            let receiver = instances
                .iter()
                .rev()
                .find(|(key, _)| key == instance_key)
                .map_or("", |(_, id)| *id);
            Some((
                "slot",
                format!("instance=\"{receiver}\" name=\"{}\"", escape(name)),
            ))
        }
        _ => None,
    }
}

pub(crate) fn raw_text(name: &str) -> bool {
    matches!(
        name,
        "script" | "style" | "xmp" | "iframe" | "noembed" | "noframes" | "plaintext"
    )
}
