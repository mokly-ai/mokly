//! Decode delivered files and read the markup that can contain document references.

use std::borrow::Cow;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_content_types::imported_content_type;
use roxmltree::{Document, NodeId, ParsingOptions};

use crate::parse;
use crate::tree::{Attribute, Element, Node};

/// Visit the trees used to scan a delivered file for document references.
///
/// Read HTML and unknown media types as HTML. Also read XML media types as XML,
/// with element namespaces and unqualified attributes. Skip all other media types.
pub fn read(path: &str, bytes: &[u8], mut visit: impl FnMut(&[Node])) {
    let guessed = mime_guess::from_path(path).first();
    let mime =
        imported_content_type(path).or_else(|| guessed.as_ref().map(|mime| mime.essence_str()));
    let xml = mime.is_some_and(|mime| {
        matches!(mime, "text/xml" | "application/xml") || mime.ends_with("+xml")
    });
    if !xml && mime.is_some_and(|mime| mime != "text/html") {
        return;
    }
    let text = decode(bytes);
    visit(&parse::html(DeliveredHtml::document(&text)));
    if xml {
        let options = ParsingOptions {
            allow_dtd: true,
            ..Default::default()
        };
        if let Ok(document) = Document::parse_with_options(&text, options) {
            visit(&xml_elements(&document));
        }
    }
}

fn decode(bytes: &[u8]) -> Cow<'_, str> {
    match bytes {
        [0xff, 0xfe, rest @ ..] => Cow::Owned(decode_utf16(rest, u16::from_le_bytes)),
        [0xfe, 0xff, rest @ ..] => Cow::Owned(decode_utf16(rest, u16::from_be_bytes)),
        _ => {
            let bytes = bytes.strip_prefix(b"\xef\xbb\xbf").unwrap_or(bytes);
            String::from_utf8_lossy(bytes)
        }
    }
}

fn decode_utf16(bytes: &[u8], decode_unit: fn([u8; 2]) -> u16) -> String {
    let (pairs, remainder) = bytes.as_chunks::<2>();
    let units = pairs.iter().copied().map(decode_unit);
    let mut text: String = char::decode_utf16(units)
        .map(|unit| unit.unwrap_or(char::REPLACEMENT_CHARACTER))
        .collect();
    if !remainder.is_empty() {
        text.push(char::REPLACEMENT_CHARACTER);
    }
    text
}

fn xml_elements(document: &Document<'_>) -> Vec<Node> {
    let mut elements = Vec::<(Option<NodeId>, Node)>::new();
    for node in document
        .descendants()
        .rev()
        .filter(roxmltree::Node::is_element)
    {
        let first_child = elements
            .iter()
            .rposition(|(parent, _)| *parent != Some(node.id()))
            .map_or(0, |index| index + 1);
        let children = elements
            .drain(first_child..)
            .rev()
            .map(|(_, node)| node)
            .collect();
        let name = node.tag_name();
        let attributes = node
            .attributes()
            .filter(|attribute| attribute.namespace().is_none())
            .map(|attribute| Attribute {
                name: attribute.name().into(),
                value: attribute.value().into(),
            })
            .collect();
        elements.push((
            node.parent().map(|parent| parent.id()),
            Node::Element(Element {
                style_owners: None,
                style_attribution: None,
                origin: None,
                navigation: None,
                source: None,
                link_control_source: None,
                name: name.name().into(),
                namespace: name.namespace().unwrap_or_default().into(),
                attributes,
                attribute_handles: Default::default(),
                children,
            }),
        ));
    }
    elements.into_iter().rev().map(|(_, node)| node).collect()
}
