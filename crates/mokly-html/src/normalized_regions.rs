//! Restore authenticated internal placements after the HTML5 adoption algorithms.

use std::collections::BTreeMap;
use std::mem;
use std::vec::IntoIter;

use crate::error::Result;
use crate::normalization::{self, ATTRIBUTE, NOSCRIPT_WRAPPER_MARK, Repair};
use crate::tree::Node;
use crate::tree_transform;

/// Name of the private comments that carry each region through the final parse.
pub(crate) const REGION_MARKER: &str = "normalize";

/// Move region markers out of each fallback element that only an enclosing end tag closes.
/// The parser puts them inside that element, after its last child.
pub(crate) fn release(nodes: Vec<Node>, repair: &Repair) -> Result<Vec<Node>> {
    if repair.unclosed.is_empty() {
        return Ok(nodes);
    }
    tree_transform::postorder(nodes, &mut |mut node| {
        let mut released = Vec::new();
        if let Node::Element(element) = &mut node
            && let Some(id) = element
                .get(ATTRIBUTE)
                .and_then(|id| repair.unclosed.get(id))
        {
            let outside = |node: &Node| {
                normalization::marker(node)
                    .and_then(|(region, _)| repair.regions.get(region))
                    .is_some_and(|placement| &placement.parent != id)
            };
            let kept = element
                .children
                .iter()
                .rposition(|child| !outside(child))
                .map_or(0, |last| last + 1);
            released = element.children.split_off(kept);
        }
        released.insert(0, node);
        Ok(released)
    })
}

/// Compare recorded parents and keep physical sibling boundaries for region markers.
pub(crate) fn classify(nodes: &[Node], repair: &mut Repair) {
    let mut edges: BTreeMap<String, Vec<(bool, usize, usize, String)>> = BTreeMap::new();
    let mut pending = vec![(nodes, "document".to_owned(), 0)];
    let mut next = 1;
    while let Some((nodes, parent_id, parent)) = pending.pop() {
        for (offset, node) in nodes.iter().enumerate() {
            if let Some((id, start)) = normalization::marker(node) {
                edges.entry(id.into()).or_default().push((
                    start,
                    parent,
                    offset,
                    parent_id.clone(),
                ));
            }
            if let Node::Element(element) = node {
                let id = element.get(ATTRIBUTE).unwrap_or("implied");
                if let Some(metadata) = repair.elements.get(id)
                    && metadata.parent != parent_id
                    && let Some(owner) = &metadata.owner
                {
                    repair.moved.insert(owner.clone());
                }
                let child_parent = match id {
                    NOSCRIPT_WRAPPER_MARK => parent_id.as_str(),
                    _ => id,
                };
                pending.push((&element.children, child_parent.into(), next));
                next += 1;
            }
        }
    }
    for (id, placement) in &repair.regions {
        let pair = edges.get(id).map(Vec::as_slice);
        if let Some([(true, first, start, parent), (false, last, end, _)]) = pair
            && first == last
            && start < end
        {
            repair.valid.insert(id.clone());
            if &placement.parent != parent {
                repair.moved.insert(id.clone());
            }
        } else {
            repair.moved.insert(id.clone());
        }
    }
}

struct Frame {
    parent: Option<Node>,
    remaining: IntoIter<Node>,
    output: Vec<Node>,
    regions: Vec<(String, Vec<Node>)>,
}

pub(crate) fn restore(nodes: Vec<Node>, repair: &mut Repair) -> Vec<Node> {
    let mut frames = vec![Frame {
        parent: None,
        remaining: nodes.into_iter(),
        output: Vec::new(),
        regions: Vec::new(),
    }];
    while let Some(frame) = frames.last_mut() {
        if let Some(mut node) = frame.remaining.next() {
            if let Some((id, start)) = normalization::marker(&node) {
                let id = id.to_owned();
                if repair.valid.contains(&id) {
                    if start {
                        frame.regions.push((id, Vec::new()));
                    } else if let Some((open, children)) = frame.regions.pop() {
                        if open == id {
                            if let Some(placement) = repair.regions.get(&id) {
                                push(
                                    &mut frame.output,
                                    &mut frame.regions,
                                    Node::Region {
                                        region: placement.region.clone(),
                                        children,
                                    },
                                );
                            }
                        } else {
                            repair.moved.extend([open, id]);
                            for child in children {
                                push(&mut frame.output, &mut frame.regions, child);
                            }
                        }
                    }
                }
                continue;
            }
            if let Node::Element(element) = &mut node {
                normalization::metadata(element, repair);
                let children = mem::take(&mut element.children);
                frames.push(Frame {
                    parent: Some(node),
                    remaining: children.into_iter(),
                    output: Vec::new(),
                    regions: Vec::new(),
                });
            } else {
                push(&mut frame.output, &mut frame.regions, node);
            }
            continue;
        }
        if let Some(mut frame) = frames.pop() {
            for (_, children) in frame.regions {
                frame.output.extend(children);
            }
            let Some(mut node) = frame.parent else {
                return frame.output;
            };
            if let Some(children) = node.children_mut() {
                *children = frame.output;
            }
            if let Some(parent) = frames.last_mut() {
                push(&mut parent.output, &mut parent.regions, node);
            }
        }
    }
    Vec::new()
}

fn push(output: &mut Vec<Node>, stack: &mut [(String, Vec<Node>)], node: Node) {
    match stack.last_mut() {
        Some((_, nodes)) => nodes.push(node),
        None => output.push(node),
    }
}
