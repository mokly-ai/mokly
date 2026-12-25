//! Resource edges collected from parsed HTML and tokenized CSS.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_css::syntax::{self, Reference};
use mokly_html::parse;
use mokly_html::tree::{self, Element, Node, RegionKind};
use mokly_model::evidence::EvidenceOwner;
use mokly_model::usage::ComponentInputOwner;

use crate::reference_positions::{self, ReferenceKind};

/// One resource reference and its material owner.
#[derive(Clone, Debug)]
pub struct ResourceReference {
    /// Authored URL or portable rendered reference.
    pub url: String,
    /// Nearest component or supplying entry owner.
    pub owner: EvidenceOwner,
    /// A speculative hint requires delivery but supplies no change evidence.
    pub speculative: bool,
    /// Ids of the ignore regions around this reference. A reader that knows both
    /// comparison sides decides which of them hide it.
    pub ignores: BTreeSet<String>,
    /// Exact logical supplier instance, absent on an entry or own component root.
    pub instance_key: Option<String>,
}

/// Collect URL-bearing attributes, style URLs, and embedded documents.
pub fn collect(nodes: &[Node]) -> Vec<ResourceReference> {
    collect_with(nodes, &|source| syntax::references(source).into())
}

/// Collect like `collect`. `styles` gives the references of each inline style text that
/// the caller follows: a direct scan, or a scan without the references it skips.
pub(crate) fn collect_with(
    nodes: &[Node],
    styles: &dyn Fn(&str) -> Arc<[Reference]>,
) -> Vec<ResourceReference> {
    let mut output = Vec::new();
    let mut instances = BTreeMap::new();
    instance_paths(nodes, &mut instances);
    walk(
        nodes,
        &EvidenceOwner::Entry,
        None,
        &instances,
        styles,
        &mut output,
    );
    output
}

enum NodeRef<'a> {
    Borrowed(&'a Node),
    Owned(Box<Node>),
}
impl NodeRef<'_> {
    fn as_ref(&self) -> &Node {
        match self {
            Self::Borrowed(node) => node,
            Self::Owned(node) => node,
        }
    }
}

enum Step<'a> {
    Node(NodeRef<'a>, EvidenceOwner, Option<String>),
    Reference(ResourceReference),
    LeaveIgnore(String),
}

fn walk(
    nodes: &[Node],
    owner: &EvidenceOwner,
    instance_key: Option<&str>,
    instances: &BTreeMap<String, String>,
    styles: &dyn Fn(&str) -> Arc<[Reference]>,
    output: &mut Vec<ResourceReference>,
) {
    let mut ignores = BTreeSet::new();
    let mut pending: Vec<_> = nodes
        .iter()
        .rev()
        .map(|node| {
            Step::Node(
                NodeRef::Borrowed(node),
                owner.clone(),
                instance_key.map(str::to_owned),
            )
        })
        .collect();
    while let Some(step) = pending.pop() {
        let (node, mut owner, mut instance_key) = match step {
            Step::Reference(reference) => {
                output.push(reference);
                continue;
            }
            Step::LeaveIgnore(id) => {
                ignores.remove(&id);
                continue;
            }
            Step::Node(node, owner, instance_key) => (node, owner, instance_key),
        };
        let mut next = Vec::new();
        let mut leave = None;
        match node.as_ref() {
            Node::Region { region, .. } => {
                owner = match &region.kind {
                    RegionKind::Instance { path, .. } | RegionKind::Root { path } => {
                        EvidenceOwner::Component { path: path.clone() }
                    }
                    RegionKind::Slot {
                        owner: ComponentInputOwner::Instance { instance_key },
                        ..
                    } => instances
                        .get(instance_key)
                        .map_or(EvidenceOwner::Entry, |path| EvidenceOwner::Component {
                            path: path.clone(),
                        }),
                    RegionKind::Slot { .. } => EvidenceOwner::Entry,
                    _ => owner,
                };
                instance_key = match &region.kind {
                    RegionKind::Instance { key, .. } => Some(key.clone()),
                    RegionKind::Root { .. } => None,
                    RegionKind::Slot {
                        owner: ComponentInputOwner::Instance { instance_key },
                        ..
                    } => Some(instance_key.clone()),
                    RegionKind::Slot { .. } => None,
                    _ => instance_key,
                };
                if let RegionKind::Ignore { id, .. } = &region.kind {
                    ignores.insert(id.clone());
                    leave = Some(Step::LeaveIgnore(id.clone()));
                }
            }
            Node::Element(element) => {
                element_references(
                    element,
                    &owner,
                    instance_key.as_deref(),
                    &ignores,
                    styles,
                    &mut next,
                );
            }
            _ => {}
        }
        next.extend(
            children(node)
                .into_iter()
                .map(|node| Step::Node(node, owner.clone(), instance_key.clone())),
        );
        next.extend(leave);
        pending.extend(next.into_iter().rev());
    }
}

fn children(node: NodeRef<'_>) -> Vec<NodeRef<'_>> {
    match node {
        NodeRef::Borrowed(node) => node.children().iter().map(NodeRef::Borrowed).collect(),
        NodeRef::Owned(mut node) => node
            .take_children()
            .into_iter()
            .map(|node| NodeRef::Owned(Box::new(node)))
            .collect(),
    }
}

fn element_references(
    element: &Element,
    owner: &EvidenceOwner,
    instance_key: Option<&str>,
    ignores: &BTreeSet<String>,
    styles: &dyn Fn(&str) -> Arc<[Reference]>,
    output: &mut Vec<Step<'_>>,
) {
    let speculative = speculative(element);
    let reference = |url| {
        Step::Reference(ResourceReference {
            url,
            owner: owner.clone(),
            speculative,
            ignores: ignores.clone(),
            instance_key: instance_key.map(str::to_owned),
        })
    };
    for attribute in &element.attributes {
        match reference_positions::kind(&element.name, &attribute.name) {
            Some(ReferenceKind::Url) => {
                output.push(reference(attribute.value.clone()));
            }
            Some(ReferenceKind::Srcset) => {
                output.extend(srcset(&attribute.value).into_iter().map(reference));
            }
            Some(ReferenceKind::EmbeddedDocument) => output.extend(
                parse::html(DeliveredHtml::document(&attribute.value))
                    .into_iter()
                    .map(|node| {
                        Step::Node(
                            NodeRef::Owned(Box::new(node)),
                            owner.clone(),
                            instance_key.map(str::to_owned),
                        )
                    }),
            ),
            None if attribute.name == "style" => output.extend(
                styles(&format!("x{{{}}}", attribute.value))
                    .iter()
                    .map(|value| reference(value.value.clone())),
            ),
            None => {}
        }
    }
    if element.name == "style" {
        for child in &element.children {
            if let Node::Text(css) = child {
                output.extend(
                    styles(css)
                        .iter()
                        .map(|value| reference(value.value.clone())),
                );
            }
        }
    }
}

fn speculative(element: &Element) -> bool {
    let rel: Vec<_> = element
        .get("rel")
        .unwrap_or("")
        .split_ascii_whitespace()
        .collect();
    element.name == "link"
        && rel.iter().any(|value| {
            value.eq_ignore_ascii_case("preload") || value.eq_ignore_ascii_case("prefetch")
        })
        && !rel
            .iter()
            .any(|value| value.eq_ignore_ascii_case("stylesheet"))
}

fn instance_paths(nodes: &[Node], paths: &mut BTreeMap<String, String>) {
    for node in tree::walk(nodes) {
        if let Node::Region { region, .. } = node
            && let RegionKind::Instance { key, path, .. } = &region.kind
        {
            paths.insert(key.clone(), path.clone());
        }
    }
}

/// Index every decoded HTML id for final fragment validation.
pub fn anchors(nodes: &[Node]) -> BTreeSet<String> {
    tree::walk(nodes)
        .filter_map(|node| match node {
            Node::Element(element) => element.get("id").map(str::to_owned),
            _ => None,
        })
        .collect()
}

fn srcset(value: &str) -> Vec<String> {
    let mut urls = Vec::new();
    let mut rest = value;
    while !rest.trim_start().is_empty() {
        rest = rest.trim_start_matches(|c: char| c.is_ascii_whitespace() || c == ',');
        let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
        let url = &rest[..end];
        if !url.is_empty() {
            urls.push(url.trim_end_matches(',').into());
        }
        rest = &rest[end..];
        if url.ends_with(',') {
            continue;
        }
        if let Some(comma) = rest.find(',') {
            rest = &rest[comma + 1..];
        } else {
            break;
        }
    }
    urls
}
