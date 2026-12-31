//! Head-only frame probe publication from authenticated composition metadata.

use std::collections::BTreeMap;

use mokly_html::composition::Composed;
use mokly_html::serialize;
use mokly_html::tree::{self, Node};
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::usage::{CatalogueUsage, ComponentRangeTarget};
use serde::Serialize;

use crate::error::{Error, Result};
use crate::frame_probe_error::FrameProbeFailure;
use crate::live_document::{LiveMap, MAP_ATTRIBUTE};

#[derive(Serialize)]
struct Metadata {
    ranges: Vec<(Option<String>, Option<usize>)>,
    links: Vec<Navigation>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<&'static str>,
}
#[derive(Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "camelCase")]
struct Navigation {
    screen_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    fragment: Option<String>,
    target: Target,
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Target {
    #[serde(rename = "self")]
    Self_,
    Top,
    Parent,
    Blank,
    Named {
        name: String,
    },
}

/// The attributes that only the frame probe writes.
const RESERVED: [Fixed; 3] = [
    fixed!("data-mokly-frame-probe"),
    fixed!("data-mokly-frame-probe-link"),
    MAP_ATTRIBUTE,
];

/// Check that a document can take the frame probe, without building the hosted copy:
/// its markup holds no reserved probe attribute, and it has a head. [`inject`] runs this
/// check first, so a document that passes it takes the probe.
pub fn check(document: &Composed, route: &str) -> Result<()> {
    let mut head = false;
    for node in tree::walk(&document.tree) {
        if let Node::Element(element) = node {
            if let Some(attribute) = RESERVED
                .into_iter()
                .find(|attribute| element.get(attribute.as_str()).is_some())
            {
                return Err(Error::FrameProbe {
                    route: route.into(),
                    reason: FrameProbeFailure::Reserved { attribute },
                });
            }
            head |= element.is_html() && element.name == "head";
        }
    }
    if head {
        Ok(())
    } else {
        Err(Error::FrameProbe {
            route: route.into(),
            reason: FrameProbeFailure::Head,
        })
    }
}

/// Add bounded inert metadata and the packaged script without changing body positions.
pub fn inject(document: &Composed, route: &str) -> Result<Vec<u8>> {
    inject_with_live(document, route, None)
}

/// Add the frame probe and optional live nodes without changing body positions.
pub fn inject_with_live(
    document: &Composed,
    route: &str,
    live: Option<LiveMap>,
) -> Result<Vec<u8>> {
    check(document, route)?;
    let mut nodes = document.tree.clone();
    let mut metadata = Metadata {
        ranges: Vec::new(),
        links: Vec::new(),
        error: None,
    };
    match &document.usage {
        CatalogueUsage::Ready {
            instances, ranges, ..
        } => {
            if instances.len() > 1024 || ranges.len() > 4096 {
                metadata.error = Some("limit");
            } else {
                for range in ranges {
                    let parent = range.parent_id.as_ref().map(|id| {
                        id.strip_prefix("r-")
                            .expect("Composed range ids use the r- prefix")
                            .parse::<usize>()
                            .expect("Composed range ids contain their integer index")
                    });
                    let key = match &range.target {
                        ComponentRangeTarget::Instance { instance_key } => {
                            Some(instance_key.clone())
                        }
                        _ => None,
                    };
                    metadata.ranges.push((key, parent));
                }
            }
        }
        _ => metadata.error = Some("unavailable"),
    }
    links(&mut nodes, &mut metadata.links, &mut BTreeMap::new());
    if metadata.links.len() > 1024 {
        metadata.error = Some("limit");
    }
    let mut text = encode(&metadata);
    if text.len() > 262_144 {
        metadata.error = Some("limit");
    }
    if metadata.error.is_some() {
        metadata.ranges.clear();
        metadata.links.clear();
        clear_links(&mut nodes);
        text = encode(&metadata);
    }
    let template = tree::element(
        "template",
        &[("data-mokly-frame-probe", "")],
        vec![Node::Text(text)],
    );
    let script = tree::element(
        "script",
        &[("src", "/mokly-viewer/client/frame-probe.js")],
        Vec::new(),
    );
    if !publish(&mut nodes, script, template, live) {
        return Err(Error::FrameProbe {
            route: route.into(),
            reason: FrameProbeFailure::Head,
        });
    }
    Ok(serialize::html(&nodes).into_bytes())
}

fn encode(metadata: &Metadata) -> String {
    serde_json::to_string(metadata).expect(
        "Inspector metadata contains strings, integer indices, and typed navigation records",
    )
}

fn links(
    nodes: &mut [Node],
    output: &mut Vec<Navigation>,
    indices: &mut BTreeMap<Navigation, usize>,
) {
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    while let Some(node) = pending.pop() {
        match node {
            Node::Element(element) => {
                if let Some(reference) = &element.navigation
                    && element.get("data-mokly-link").is_some()
                {
                    let navigation = Navigation {
                        screen_path: reference.target.clone(),
                        fragment: reference.fragment.clone(),
                        target: match element.get("data-mokly-target").unwrap_or("_self") {
                            "_self" => Target::Self_,
                            "_top" => Target::Top,
                            "_parent" => Target::Parent,
                            "_blank" => Target::Blank,
                            name => Target::Named { name: name.into() },
                        },
                    };
                    if !wire_link(&navigation) {
                        pending.extend(element.children.iter_mut().rev());
                        continue;
                    }
                    let index = *indices.entry(navigation.clone()).or_insert_with(|| {
                        let index = output.len();
                        output.push(navigation);
                        index
                    });
                    element.set("data-mokly-frame-probe-link", index.to_string());
                }
                pending.extend(element.children.iter_mut().rev());
            }
            Node::Region { children, .. } => pending.extend(children.iter_mut().rev()),
            _ => {}
        }
    }
}

fn clear_links(nodes: &mut [Node]) {
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    while let Some(node) = pending.pop() {
        match node {
            Node::Element(element) => {
                element.take("data-mokly-frame-probe-link");
                pending.extend(element.children.iter_mut().rev());
            }
            Node::Region { children, .. } => pending.extend(children.iter_mut().rev()),
            _ => {}
        }
    }
}

/// Put the script before every authored node of the head, so that no authored base or
/// policy acts on it, and the template after them, so that a long map does not push an
/// authored charset out of the bytes that a browser scans for it.
fn publish(nodes: &mut [Node], script: Node, template: Node, live: Option<LiveMap>) -> bool {
    let mut pending: Vec<_> = nodes.iter_mut().rev().collect();
    while let Some(node) = pending.pop() {
        if let Node::Element(element) = node
            && element.is_html()
            && element.name == "head"
        {
            element.children.insert(0, script);
            if let Some(map) = live {
                element.children.extend(map.nodes());
            }
            element.children.push(template);
            return true;
        }
        if let Some(children) = node.children_mut() {
            pending.extend(children.iter_mut().rev());
        }
    }
    false
}

fn wire_fragment(fragment: &str) -> bool {
    fragment
        .as_bytes()
        .first()
        .is_some_and(u8::is_ascii_alphabetic)
        && fragment
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"_:.-".contains(&byte))
}

fn wire_link(link: &Navigation) -> bool {
    link.screen_path.len() <= 256
        && link
            .fragment
            .as_ref()
            .is_none_or(|fragment| fragment.len() <= 256 && wire_fragment(fragment))
        && !matches!(&link.target, Target::Named { name } if name.len() > 256)
}
