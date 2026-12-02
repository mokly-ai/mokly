//! Elements that decide which documents a document loads: the elements that load
//! another document, and the `base` element, which sets the address that they load.

use crate::tree::{self, Node};

/// The attribute that names the document that an element loads: `src` of
/// `iframe`, `frame`, and `embed`, and `data` of `object`. Every other element
/// loads no document through an attribute.
pub fn source_attribute(name: &str) -> Option<&'static str> {
    match name {
        "iframe" | "frame" | "embed" => Some("src"),
        "object" => Some("data"),
        _ => None,
    }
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
