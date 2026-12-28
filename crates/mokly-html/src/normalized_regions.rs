//! Restore authenticated internal placements after the HTML5 adoption algorithms.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;
use std::vec::IntoIter;

use crate::normalization::{self, ATTRIBUTE, NOSCRIPT_WRAPPER_MARK, Repair};
use crate::noscript_holders::{self, number};
use crate::tree::Node;

/// Name of the private comments that carry each region through the final parse.
pub(crate) const REGION_MARKER: &str = "normalize";

struct Host {
    node: Option<Node>,
    number: Option<usize>,
    remaining: IntoIter<Node>,
    output: Vec<Node>,
    /// Markers that belong after the child that the walk is inside.
    released: Vec<Node>,
}

/// Move region markers out of each fallback element that only an enclosing end tag closes.
/// The parser puts them inside that element, after its last child. It also ignores some end
/// tags before the closing one, so each marker returns to its recorded parent. A region that
/// parser repair put inside the element keeps its end marker there.
/// The second result names each such element that needs a wrapper: no enclosing end tag closes it
/// in this parse, or its own content already closed it.
pub(crate) fn release(nodes: Vec<Node>, repair: &Repair) -> (Vec<Node>, BTreeSet<String>) {
    let mut stale = BTreeSet::new();
    if repair.unclosed.is_empty() {
        return (nodes, stale);
    }
    let mut hosts = vec![Host::new(None, nodes)];
    let mut open: BTreeMap<usize, Vec<usize>> = BTreeMap::new();
    while let Some(host) = hosts.last_mut() {
        if let Some(mut node) = host.remaining.next() {
            if let Some(children) = node.children_mut() {
                let children = mem::take(children);
                if let Some(fallback) =
                    host_id(&node).and_then(|id| repair.elements.get(id)?.fallback)
                    && open.get(&fallback).is_none_or(Vec::is_empty)
                {
                    stale.insert(fallback.to_string());
                }
                let host = Host::new(Some(node), children);
                if let Some(number) = host.number {
                    open.entry(number).or_default().push(hosts.len());
                }
                hosts.push(host);
            } else {
                host.output.push(node);
            }
            continue;
        }
        let Some(mut host) = hosts.pop() else { break };
        let Some(mut node) = host.node.take() else {
            return (host.output, stale);
        };
        if let Some(positions) = host.number.and_then(|number| open.get_mut(&number)) {
            positions.pop();
        }
        let position = |number: usize| open.get(&number)?.last().copied();
        if let Some(id) = host_id(&node)
            && let Some(holder) = repair.unclosed.get(id)
        {
            if noscript_holders::stale(*holder, &repair.holders, |number| {
                position(number).is_some()
            }) {
                stale.insert(id.to_owned());
            }
            let outside =
                |node: &Node| recorded_parent(node, repair).is_some_and(|parent| parent != id);
            let content = host
                .output
                .iter()
                .rposition(|child| !outside(child))
                .map_or(0, |last| last + 1);
            let (inside, trailing) = host.output.split_at(content);
            let started: BTreeSet<_> = inside.iter().filter_map(normalization::marker).collect();
            let kept = trailing
                .iter()
                .rposition(|child| {
                    normalization::marker(child)
                        .is_some_and(|(region, start)| !start && started.contains(&(region, true)))
                })
                .map_or(content, |last| content + last + 1);
            for marker in host.output.split_off(kept) {
                let target = recorded_parent(&marker, repair)
                    .and_then(number)
                    .and_then(position)
                    .unwrap_or(hosts.len() - 1);
                hosts[target].released.push(marker);
            }
        }
        if let Some(children) = node.children_mut() {
            *children = host.output;
        }
        if let Some(parent) = hosts.last_mut() {
            parent.output.push(node);
            parent.output.append(&mut parent.released);
        }
    }
    (Vec::new(), stale)
}

impl Host {
    fn new(node: Option<Node>, children: Vec<Node>) -> Self {
        Self {
            number: node.as_ref().and_then(host_id).and_then(number),
            node,
            remaining: children.into_iter(),
            output: Vec::new(),
            released: Vec::new(),
        }
    }
}

fn host_id(node: &Node) -> Option<&str> {
    match node {
        Node::Element(element) => element.get(ATTRIBUTE),
        _ => None,
    }
}

fn recorded_parent<'a>(node: &Node, repair: &'a Repair) -> Option<&'a str> {
    let (region, _) = normalization::marker(node)?;
    Some(repair.regions.get(region)?.parent.as_str())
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
