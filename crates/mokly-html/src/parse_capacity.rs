//! Charge the allocations retained by a rendered parse result.

use std::borrow::Cow;
use std::mem::size_of;

use mokly_model::catalogue::SourceLocation;

use crate::parse_result::{ParseRepair, ParsedBody};
use crate::tree::{self, Attribute, Node};

/// Allow for the result header, its shared pointer, and both cache indices.
const ENTRY_BYTES: usize = 512;

pub(crate) fn retained(parsed: &ParsedBody) -> usize {
    let outcome = match &parsed.outcome {
        Ok(nodes) => tree_bytes(nodes),
        Err(issue) => issue.message.heap_bytes() + source_bytes(issue.location.as_ref()),
    };
    let mut repairs = parsed.repairs.capacity() * size_of::<ParseRepair>();
    for repair in &parsed.repairs {
        repairs += source_bytes(repair.location.as_ref());
        if let Cow::Owned(message) = &repair.message {
            repairs += message.capacity();
        }
    }
    ENTRY_BYTES + outcome + repairs
}

/// The parser creates only markup and its source annotations. Composition adds regions and metadata.
fn tree_bytes(nodes: &Vec<Node>) -> usize {
    let mut bytes = nodes.capacity() * size_of::<Node>();
    for node in tree::walk(nodes) {
        match node {
            Node::Text(text) | Node::Comment(text) | Node::Doctype(text) => {
                bytes += text.capacity()
            }
            Node::Element(element) => {
                bytes += element.name.capacity()
                    + element.namespace.capacity()
                    + element.children.capacity() * size_of::<Node>()
                    + element.attributes.capacity() * size_of::<Attribute>()
                    + element.attribute_handles.heap_bytes()
                    + element.origin.as_ref().map_or(0, String::capacity)
                    + source_bytes(element.source.as_ref());
                for attribute in &element.attributes {
                    bytes += attribute.name.capacity() + attribute.value.capacity();
                }
            }
            Node::Region { .. } => {}
        }
    }
    bytes
}

fn source_bytes(source: Option<&SourceLocation>) -> usize {
    source.map_or(0, |source| {
        source.path.capacity() + source.export.as_ref().map_or(0, String::capacity)
    })
}
