//! Number the body of a normalized HTML view for element inspection.

use std::collections::HashMap;
use std::slice;

use mokly_model::element_map::{
    ElementMapV1, ElementPlace, ElementRegion, ElementRegionKind, ElementRow, ElementSource,
    FNV1A_OFFSET_BASIS, extend_tag_checksum, fnv1a, tag_digest,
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
        regions: region_table(ranges),
        rows: Vec::new(),
    };
    number_body(&mut map, body(&document.tree), element_limit)?;
    map.count = map.rows.len();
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
    inert: bool,
    end: FrameEnd,
}

enum FrameEnd {
    None,
    Element,
    Region { first_row: usize },
}

struct OpenElement {
    number: usize,
    child_count: usize,
    text: TextDigest,
}

/// Region frames inherit the open element, since a region is transparent to the DOM.
/// A region records a place on exit when the walk wrote no row inside it.
fn number_body<'a>(map: &mut ElementMapV1, nodes: &'a [Node], element_limit: usize) -> Option<()> {
    let mut strings = HashMap::new();
    let mut tag_digests = HashMap::new();
    let mut open: Vec<OpenElement> = Vec::new();
    let mut body_children = 0;
    let mut frames = vec![Frame {
        nodes: nodes.iter(),
        region: None,
        inert: false,
        end: FrameEnd::None,
    }];
    while let Some(frame) = frames.last_mut() {
        let Some(node) = frame.nodes.next() else {
            match frame.end {
                FrameEnd::Element => {
                    if let Some(element) = open.pop() {
                        map.rows[element.number].7 = element.text.hash;
                    }
                }
                FrameEnd::Region { first_row } if first_row == map.rows.len() => {
                    if let Some(region) = frame.region.and_then(|index| map.regions.get_mut(index))
                    {
                        region.2 = Some(
                            open.last()
                                .map_or(ElementPlace(None, body_children), |parent| {
                                    ElementPlace(Some(parent.number), parent.child_count)
                                }),
                        );
                    }
                }
                _ => {}
            }
            frames.pop();
            continue;
        };
        let owner = frame.region;
        let inert = frame.inert;
        match node {
            Node::Element(element) => {
                if inert || (element.is_html() && element.name == "template") {
                    if !element.children.is_empty() {
                        frames.push(Frame {
                            nodes: element.children.iter(),
                            region: owner,
                            inert: true,
                            end: FrameEnd::None,
                        });
                    }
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
                let tag = intern(&element.name);
                let digest = tag_digests
                    .entry(tag)
                    .or_insert_with(|| tag_digest(&element.name));
                map.tag_checksum = extend_tag_checksum(map.tag_checksum, *digest);
                let parent = if let Some(parent) = open.last_mut() {
                    parent.child_count += 1;
                    Some(parent.number)
                } else {
                    body_children += 1;
                    None
                };
                map.rows.push(ElementRow(
                    tag,
                    namespace(element),
                    parent,
                    owner,
                    element.get("id").map(&mut intern),
                    element.get("class").map(&mut intern),
                    element.source.as_ref().map(|source| {
                        ElementSource(intern(&source.path), source.line, source.column)
                    }),
                    FNV1A_OFFSET_BASIS,
                ));
                if !element.children.is_empty() {
                    open.push(OpenElement {
                        number,
                        child_count: 0,
                        text: TextDigest::new(),
                    });
                    frames.push(Frame {
                        nodes: element.children.iter(),
                        region: owner,
                        inert: element.is_html() && element.name == "noscript",
                        end: FrameEnd::Element,
                    });
                }
            }
            Node::Region { region, children } => {
                let (region, end) = match region.kind {
                    RegionKind::Ignore { .. } => (owner, FrameEnd::None),
                    _ => (
                        region
                            .id
                            .strip_prefix("r-")
                            .and_then(|number| number.parse().ok()),
                        FrameEnd::Region {
                            first_row: map.rows.len(),
                        },
                    ),
                };
                frames.push(Frame {
                    nodes: children.iter(),
                    region,
                    inert,
                    end,
                });
            }
            Node::Text(text) => {
                if !inert && let Some(parent) = open.last_mut() {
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
            ElementRegion(kind, key.cloned(), None)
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
#[path = "_tests_/element_map_place_tests.rs"]
mod element_map_place_tests;
#[cfg(test)]
#[path = "_tests_/element_map_template_tests.rs"]
mod element_map_template_tests;
#[cfg(test)]
#[path = "_tests_/element_map_tests.rs"]
mod element_map_tests;
