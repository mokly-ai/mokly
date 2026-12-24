//! Linked CSS matches in its composed document, including embedded HTML and srcdoc.

use std::borrow::Cow;
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::Arc;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_css::containment::ContainmentPath;
use mokly_css::match_tree::MatchTree;
use mokly_graph::reference_positions::{self, ReferenceKind};
use mokly_graph::urls::local_target;
use mokly_html::parse;
use mokly_html::tree::Node;
use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::matching_tree;
use crate::resource_memo::ResourceMemo;

pub(crate) mod matching;
mod readers;

pub(crate) const ROOT: &str = "root";

pub(crate) struct RootDocument<'a> {
    pub(crate) source: &'a str,
    pub(crate) nodes: &'a [Node],
    pub(crate) tree: Option<&'a Arc<MatchTree>>,
}

pub(crate) struct CssDocument<'a> {
    pub(crate) id: String,
    pub(crate) source: String,
    pub(crate) tree: Arc<MatchTree>,
    pub(crate) nodes: Cow<'a, [Node]>,
    pub(crate) stylesheets: BTreeSet<String>,
}

impl<'a> CssDocument<'a> {
    pub(crate) fn from_root(root: RootDocument<'a>) -> Option<Self> {
        Some(Self {
            id: ROOT.into(),
            source: root.source.into(),
            tree: root.tree?.clone(),
            nodes: Cow::Borrowed(root.nodes),
            stylesheets: BTreeSet::new(),
        })
    }
}

pub(crate) fn collect<'a>(
    memo: &dyn ResourceMemo,
    side: ReviewSide,
    root: RootDocument<'a>,
    aliases: &BTreeMap<String, String>,
) -> Result<Vec<CssDocument<'a>>> {
    let Some(tree) = root.tree else {
        return Ok(Vec::new());
    };
    let mut queue = VecDeque::from([(
        ROOT.to_owned(),
        root.source.to_owned(),
        tree.clone(),
        Cow::Borrowed(root.nodes),
        Vec::new(),
    )]);
    let mut visited = BTreeSet::from([ROOT.to_owned()]);
    let mut documents = Vec::new();
    while let Some((id, source, tree, nodes, ancestors)) = queue.pop_front() {
        let mut stylesheets = BTreeSet::new();
        let mut frames = 0;
        for element in &tree.elements {
            if element.ignored {
                continue;
            }
            if element.name == "link"
                && element.attributes.get("rel").is_some_and(|rel| {
                    rel.split_ascii_whitespace()
                        .any(|value| value.eq_ignore_ascii_case("stylesheet"))
                })
                && let Some(href) = element.attributes.get("href")
                && let Ok(Some(route)) = local_target(&source, href)
            {
                imports(memo, side, &route, aliases, &mut stylesheets)?;
            }
            if !matches!(element.name.as_str(), "iframe" | "object" | "embed") {
                continue;
            }
            let frame = frames;
            frames += 1;
            if reference_positions::kind(&element.name, "srcdoc")
                == Some(ReferenceKind::EmbeddedDocument)
                && let Some(srcdoc) = element.attributes.get("srcdoc")
            {
                let id = format!("{id}#srcdoc-{frame}");
                if !visited.insert(id.clone()) {
                    continue;
                }
                let nodes = parse::html(DeliveredHtml::document(srcdoc));
                let embedded = Arc::new(matching_tree::embedded(
                    &nodes,
                    &element.regions,
                    &element.owner,
                ));
                queue.push_back((
                    id,
                    source.clone(),
                    embedded,
                    Cow::Owned(nodes),
                    ancestors.clone(),
                ));
                continue;
            }
            let attribute = if element.name == "object" {
                "data"
            } else {
                "src"
            };
            let Some(reference) = element.attributes.get(attribute) else {
                continue;
            };
            let Ok(Some(route)) = local_target(&source, reference) else {
                continue;
            };
            if (!route.ends_with(".html") && !route.ends_with(".htm")) || ancestors.contains(&route)
            {
                continue;
            }
            let identity = aliases.get(&route).unwrap_or(&route);
            let id = frame_id(identity, &element.regions, &element.owner);
            if !visited.insert(id.clone()) {
                continue;
            }
            let Some(bytes) = memo.read(side, &route)? else {
                continue;
            };
            let nodes = parse::html(DeliveredHtml::document(&String::from_utf8_lossy(&bytes)));
            let embedded = Arc::new(matching_tree::embedded(
                &nodes,
                &element.regions,
                &element.owner,
            ));
            let mut ancestors = ancestors.clone();
            ancestors.push(route.clone());
            queue.push_back((id, route, embedded, Cow::Owned(nodes), ancestors));
        }
        documents.push(CssDocument {
            id,
            source,
            tree,
            nodes,
            stylesheets,
        });
    }
    Ok(documents)
}

/// One document for each route and frame chain. Linked CSS attribution reads only the frame
/// owner and the path and root flag of each region, so frames that agree on these share one
/// document, and both sides pair by the same key. A top-level entry frame keeps its route.
fn frame_id(route: &str, regions: &ContainmentPath, owner: &EvidenceOwner) -> String {
    if regions.is_empty() && *owner == EvidenceOwner::Entry {
        return route.to_owned();
    }
    let mut id = format!("{route}\u{1f}");
    if let EvidenceOwner::Component { path } = owner {
        id.push_str(path);
    }
    for region in regions.iter() {
        id.push('\u{1f}');
        id.push_str(&region.path);
        id.push(if region.root { '!' } else { '.' });
    }
    id
}

fn imports(
    memo: &dyn ResourceMemo,
    side: ReviewSide,
    route: &str,
    aliases: &BTreeMap<String, String>,
    output: &mut BTreeSet<String>,
) -> Result<()> {
    let mut queue = vec![route.to_owned()];
    while let Some(route) = queue.pop() {
        let identity = aliases.get(&route).unwrap_or(&route);
        if !output.insert(identity.clone()) {
            continue;
        }
        queue.extend(memo.fact(side, &route)?.imports);
    }
    Ok(())
}
