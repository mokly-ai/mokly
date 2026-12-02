//! Number the body of a normalized HTML view for element inspection.

use std::collections::HashMap;
use std::slice;

use mokly_model::element_map::{
    ElementMapV1, ElementRegion, ElementRegionKind, ElementRow, ElementSource, FNV1A_OFFSET_BASIS,
    checksum_tag, fnv1a,
};
use mokly_model::usage::{CatalogueUsage, ComponentRangeRecord, ComponentRangeTarget};
use mokly_model::versions::ELEMENT_MAP;

use crate::composition::Composed;
use crate::tree::{Element, Node, RegionKind};

/// Build the map of a normalized screen or component view with ready usage.
/// A view that exceeds the element limit has no map.
pub fn build(document: &Composed, element_limit: usize) -> Option<ElementMapV1> {
    let CatalogueUsage::Ready { ranges, .. } = &document.usage else {
        return None;
    };
    let mut map = ElementMapV1 {
        schema_version: ELEMENT_MAP,
        count: 0,
        tag_checksum: FNV1A_OFFSET_BASIS,
        strings: Vec::new(),
        regions: Vec::new(),
        rows: Vec::new(),
    };
    number_body(&mut map, body(&document.tree), element_limit)?;
    map.count = map.rows.len();
    map.regions = region_table(ranges);
    Some(map)
}

fn body(nodes: &[Node]) -> &[Node] {
    html_children(nodes, "html")
        .and_then(|children| html_children(children, "body"))
        .unwrap_or_default()
}

fn html_children<'a>(nodes: &'a [Node], name: &str) -> Option<&'a [Node]> {
    nodes.iter().find_map(|node| match node {
        Node::Element(element) if element.is_html() && element.name == name => {
            Some(element.children.as_slice())
        }
        _ => None,
    })
}

struct Frame<'a> {
    nodes: slice::Iter<'a, Node>,
    region: Option<usize>,
    ends_element: bool,
}

struct OpenElement {
    number: usize,
    text: TextDigest,
}

/// Region frames inherit the open element, since a region is transparent to the DOM.
fn number_body<'a>(map: &mut ElementMapV1, nodes: &'a [Node], element_limit: usize) -> Option<()> {
    let mut strings = HashMap::new();
    let mut open: Vec<OpenElement> = Vec::new();
    let mut frames = vec![Frame {
        nodes: nodes.iter(),
        region: None,
        ends_element: false,
    }];
    while let Some(frame) = frames.last_mut() {
        let Some(node) = frame.nodes.next() else {
            if frame.ends_element
                && let Some(element) = open.pop()
            {
                map.rows[element.number].7 = element.text.hash;
            }
            frames.pop();
            continue;
        };
        let owner = frame.region;
        match node {
            Node::Element(element) => {
                if element.is_html() && element.name == "template" {
                    continue;
                }
                let number = map.rows.len();
                if number >= element_limit {
                    return None;
                }
                let mut intern = |value: &'a str| {
                    *strings.entry(value).or_insert_with(|| {
                        let index = map.strings.len();
                        map.strings.push(value.to_owned());
                        index
                    })
                };
                map.tag_checksum = checksum_tag(map.tag_checksum, &element.name);
                map.rows.push(ElementRow(
                    intern(element.name.as_str()),
                    namespace(element),
                    open.last().map(|parent| parent.number),
                    owner,
                    element.get("id").map(&mut intern),
                    element.get("class").map(&mut intern),
                    element.source.as_ref().map(|source| {
                        ElementSource(intern(&source.path), source.line, source.column)
                    }),
                    FNV1A_OFFSET_BASIS,
                ));
                let opaque = element.is_html() && element.name == "noscript";
                if !opaque && !element.children.is_empty() {
                    open.push(OpenElement {
                        number,
                        text: TextDigest::new(),
                    });
                    frames.push(Frame {
                        nodes: element.children.iter(),
                        region: owner,
                        ends_element: true,
                    });
                }
            }
            Node::Region { region, children } => {
                let region = match region.kind {
                    RegionKind::Ignore { .. } => owner,
                    _ => region
                        .id
                        .strip_prefix("r-")
                        .and_then(|number| number.parse().ok()),
                };
                frames.push(Frame {
                    nodes: children.iter(),
                    region,
                    ends_element: false,
                });
            }
            Node::Text(text) => {
                if let Some(parent) = open.last_mut() {
                    parent.text.append(text);
                }
            }
            Node::Comment(_) | Node::Doctype(_) => {}
        }
    }
    Some(())
}

fn namespace(element: &Element) -> u8 {
    match element.namespace.as_str() {
        "http://www.w3.org/2000/svg" => 1,
        "http://www.w3.org/1998/Math/MathML" => 2,
        _ => 0,
    }
}

fn region_table(ranges: &[ComponentRangeRecord]) -> Vec<ElementRegion> {
    let mut placements = HashMap::new();
    ranges
        .iter()
        .map(|range| {
            let (kind, key) = match &range.target {
                ComponentRangeTarget::Root => (ElementRegionKind::Root, None),
                ComponentRangeTarget::Instance { instance_key } => {
                    (ElementRegionKind::Instance, Some(instance_key))
                }
                ComponentRangeTarget::Slot { slot_key } => {
                    (ElementRegionKind::Slot, Some(slot_key))
                }
            };
            let next = placements.entry((kind, key)).or_insert(0);
            let region = ElementRegion(kind, key.cloned(), *next);
            *next += 1;
            region
        })
        .collect()
}

struct TextDigest {
    hash: u32,
    started: bool,
    space: bool,
}

impl TextDigest {
    fn new() -> Self {
        Self {
            hash: FNV1A_OFFSET_BASIS,
            started: false,
            space: false,
        }
    }

    /// Hold whitespace until the next non-whitespace byte, even across child nodes.
    fn append(&mut self, text: &str) {
        for &byte in text.as_bytes() {
            if byte.is_ascii_whitespace() {
                self.space = self.started;
            } else {
                if self.space {
                    self.hash = fnv1a(self.hash, b" ");
                    self.space = false;
                }
                self.hash = fnv1a(self.hash, slice::from_ref(&byte));
                self.started = true;
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/element_map_template_tests.rs"]
mod element_map_template_tests;
#[cfg(test)]
#[path = "_tests_/element_map_tests.rs"]
mod element_map_tests;
