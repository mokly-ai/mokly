//! Elements that load another document into the document that holds them.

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

/// Whether any element of the tree, region children included, can load
/// another document, through its source attribute or an `srcdoc` document.
pub fn holds_embedding_element(nodes: &[Node]) -> bool {
    tree::walk(nodes).any(
        |node| matches!(node, Node::Element(element) if source_attribute(&element.name).is_some()),
    )
}
