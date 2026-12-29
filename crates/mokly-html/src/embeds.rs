//! Elements that decide what a document loads: the elements that load another document,
//! the `base` element, which sets the address that they load, and the `style` element.

use crate::tree::{self, Element, Node};

const HTML: &str = "http://www.w3.org/1999/xhtml";
const SVG: &str = "http://www.w3.org/2000/svg";

/// The document that a browser loads in the nested frame of an element.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum EmbeddedDocument<'a> {
    /// The HTML text of an `srcdoc` attribute.
    Inline(&'a str),
    /// The address of the document, relative to the document of the element.
    Address(&'a str),
    /// A nested frame that no attribute gives a document.
    Blank,
}

/// The document that an element loads, or `None` for an element that has no nested
/// frame. An HTML `iframe` loads its `srcdoc` when present and its `src` otherwise.
/// `attribute` gives the value of an attribute of the element.
pub fn embedded_document<'a>(
    namespace: &str,
    name: &str,
    attribute: &dyn Fn(&str) -> Option<&'a str>,
) -> Option<EmbeddedDocument<'a>> {
    if namespace != HTML {
        return None;
    }
    let source = source_attribute(name)?;
    if name == "iframe"
        && let Some(srcdoc) = attribute("srcdoc")
    {
        return Some(EmbeddedDocument::Inline(srcdoc));
    }
    Some(attribute(source).map_or(EmbeddedDocument::Blank, EmbeddedDocument::Address))
}

/// The attribute that names the document that an element loads: `src` of
/// `iframe`, `frame`, and `embed`, and `data` of `object`. Every other element
/// loads no document through an attribute.
fn source_attribute(name: &str) -> Option<&'static str> {
    match name {
        "iframe" | "frame" | "embed" => Some("src"),
        "object" => Some("data"),
        _ => None,
    }
}

/// Find the first HTML base with an href outside template contents.
pub fn first_base_href(nodes: &[Node]) -> Option<&str> {
    let mut pending: Vec<_> = nodes.iter().rev().collect();
    while let Some(node) = pending.pop() {
        if let Node::Element(element) = node
            && element.is_html()
        {
            if element.name == "base"
                && let Some(href) = element.get("href")
            {
                return Some(href);
            }
            if element.name == "template" {
                continue;
            }
        }
        pending.extend(node.children().iter().rev());
    }
    None
}

/// Whether any element of the tree, region children included, can load another
/// document, through its source attribute or an `srcdoc` document, or is a
/// `base` element. A reader that follows embedded documents finds no target and
/// no address that it cannot resolve in a tree without such an element.
pub fn holds_embed_markup(nodes: &[Node]) -> bool {
    tree::walk(nodes).any(|node| {
        matches!(node, Node::Element(element)
            if element.name == "base" || source_attribute(&element.name).is_some())
    })
}

/// Whether a browser reads the text of an element as a stylesheet: a `style` element of
/// HTML or SVG whose `type` is absent, empty, or `text/css`.
pub fn holds_css(element: &Element) -> bool {
    element.name == "style"
        && (element.namespace == HTML || element.namespace == SVG)
        && element
            .get("type")
            .is_none_or(|kind| kind.is_empty() || kind.eq_ignore_ascii_case("text/css"))
}
