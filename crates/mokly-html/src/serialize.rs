//! Deterministic document bytes and frame probe markers with an explicit traversal stack.

use crate::normalization::ATTRIBUTE;
use crate::noscript_tags::{Closers, End, Tag, writes_bytes};
use crate::text_mode::{TextMode, Token};
use crate::tree::{Element, Node, Region, RegionKind};

enum Step<'a> {
    Node(&'a Node, bool),
    ElementEnd(Tag<'a>, bool, Token, Closers),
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

/// Serialize a document. The normalization pass marks generated wrappers.
/// A conservative retry escapes all text and disables plaintext prediction.
pub(crate) fn document_with_options(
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
                mode.leave(token, name);
                if tag.end == End::Written && mode.plaintext() == entered_plaintext {
                    if entered_plaintext {
                        mode.write_raw(&format!("</{name}>"), &mut output);
                    } else {
                        output.push_str(&format!("</{name}>"));
                    }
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
            Node::Comment(text) => {
                if !(mode.plaintext() && text.starts_with("mokly-normalize:")) {
                    mode.write_raw(&format!("<!--{text}-->"), &mut output);
                }
            }
            Node::Doctype(name) => output.push_str(&format!("<!doctype {name}>")),
            Node::Element(element) => {
                let plaintext = mode.plaintext();
                let inside_noscript = mode.inside_noscript() && !plaintext;
                let mut closers = if inside_noscript {
                    following_closers(&pending)
                } else {
                    Closers::default()
                };
                let tag = if inside_noscript && element.name.eq_ignore_ascii_case("noscript") {
                    Tag::nested(element, mode.namespace_for("noscript"), closers)
                } else {
                    Tag::paired(&element.name)
                };
                if let Some((wrapper, token)) =
                    tag.open_wrapper(element, &mut mode, &mut output, wrapper_mark)
                {
                    closers = closers.before(&wrapper, token.namespace, mode.in_html_template());
                    pending.push(Step::ElementEnd(wrapper, plaintext, token, closers));
                }
                start(element, &tag, &mut output, plaintext);
                let token = mode.enter(element, tag.name);
                if !plaintext && mode.plaintext() {
                    plaintext_start = Some(PlaintextStart {
                        id: element.get(ATTRIBUTE).unwrap_or_default().into(),
                        prefix_end: output.len(),
                    });
                }
                if tag.end == End::SelfClosing || (element.is_html() && void(&element.name)) {
                    mode.leave(token, tag.name);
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
            Step::ElementEnd(_, _, _, closes) => return *closes,
            Step::Node(node, _) if !writes_bytes(node) => continue,
            Step::RegionEnd(_, None, _) => continue,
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

fn start(element: &Element, tag: &Tag<'_>, output: &mut String, plaintext: bool) {
    output.push('<');
    output.push_str(tag.name);
    for attribute in &element.attributes {
        if plaintext && attribute.name == ATTRIBUTE {
            continue;
        }
        output.push_str(&format!(
            " {}=\"{}\"",
            attribute.name,
            escape(&attribute.value)
        ));
    }
    output.push_str(if tag.end == End::SelfClosing {
        "/>"
    } else {
        ">"
    });
    if element.is_html()
        && matches!(element.name.as_str(), "pre" | "textarea" | "listing")
        && matches!(element.children.first(), Some(Node::Text(text)) if text.starts_with('\n'))
    {
        output.push('\n');
    }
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

fn void(name: &str) -> bool {
    matches!(
        name,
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
}
