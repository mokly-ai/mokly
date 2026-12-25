//! Changed CSS matches in its composed document, including embedded HTML and srcdoc.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::Arc;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_css::containment::ContainmentPath;
use mokly_css::match_tree::{MatchElement, MatchTree};
use mokly_graph::closure::Closure;
use mokly_graph::urls::local_target;
use mokly_html::embeds::{self, EmbeddedDocument};
use mokly_html::parse;
use mokly_html::tree::Node;
use mokly_model::evidence::EvidenceOwner;
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::matching_tree;
use crate::resource_memo::ResourceMemo;

use self::sources::{Sheets, StyleSources};

pub(crate) mod matching;
mod readers;
mod sources;

/// The identity of the view itself, which has another route on each side of a move.
const ROOT: &str = "root";

#[derive(Clone, Copy)]
pub(crate) struct RootDocument<'a> {
    pub(crate) source: &'a str,
    pub(crate) nodes: &'a [Node],
    pub(crate) tree: Option<&'a Arc<MatchTree>>,
    /// The ignore regions that hide their content, as in `tree`.
    pub(crate) ignored: &'a BTreeSet<String>,
}

pub(crate) struct CssDocument<'a> {
    /// The current route of the document, or `ROOT` for the view, and its place in the view: its
    /// frame chain and its `srcdoc` positions. A `srcdoc` document keeps the route of its parent.
    pub(crate) id: [String; 2],
    pub(crate) source: String,
    /// The component that loads the frame. The view and its `srcdoc` documents have none.
    pub(crate) component: Option<String>,
    pub(crate) tree: Arc<MatchTree>,
    pub(crate) sources: StyleSources<'a>,
    /// Validated stylesheets, or none for a move candidate, whose check matches no linked rule.
    pub(crate) sheets: Sheets,
}

impl<'a> CssDocument<'a> {
    pub(crate) fn from_root(root: RootDocument<'a>) -> Option<Self> {
        Some(Self {
            id: [ROOT.into(), String::new()],
            source: root.source.into(),
            component: None,
            tree: root.tree?.clone(),
            sources: StyleSources::read(root.nodes, root.source, root.ignored),
            sheets: Sheets::default(),
        })
    }

    fn embedded(
        id: [String; 2],
        source: String,
        component: Option<String>,
        html: &str,
        element: &MatchElement,
    ) -> Self {
        let nodes = parse::html(DeliveredHtml::document(html));
        Self {
            id,
            tree: Arc::new(matching_tree::embedded(
                &nodes,
                &element.regions,
                &element.owner,
            )),
            sources: StyleSources::read(&nodes, &source, &BTreeSet::new()).into_owned(),
            source,
            component,
            sheets: Sheets::default(),
        }
    }
}

/// Read the documents of a view and the stylesheets of `closure` that each one reaches. A
/// stylesheet that the closure lacks gives no evidence, so nothing reads it here.
pub(crate) fn collect<'a>(
    memo: &dyn ResourceMemo,
    side: ReviewSide,
    root: RootDocument<'a>,
    closure: &Closure,
    aliases: &BTreeMap<String, String>,
) -> Result<Vec<CssDocument<'a>>> {
    let mut queue: VecDeque<_> = CssDocument::from_root(root)
        .map(|document| (document, Vec::new()))
        .into_iter()
        .collect();
    let mut visited = BTreeSet::new();
    let mut documents = Vec::new();
    while let Some((mut document, ancestors)) = queue.pop_front() {
        let mut named = document.sources.named_sheets();
        named.retain(|route| closure.evidence.iter().any(|item| item.path == *route));
        document.sheets.follow(memo, side, named)?;
        let mut frames = 0;
        for element in document
            .tree
            .elements
            .iter()
            .filter(|element| !element.ignored)
        {
            let Some(embedded) =
                embeds::embedded_document(&element.namespace, &element.name, &|name| {
                    element.attributes.get(name).map(String::as_str)
                })
            else {
                continue;
            };
            let frame = frames;
            frames += 1;
            let reference = match embedded {
                EmbeddedDocument::Blank => continue,
                EmbeddedDocument::Inline(html) => {
                    let [route, chain] = &document.id;
                    let id = [route.clone(), format!("{chain}#srcdoc-{frame}")];
                    if visited.insert(id.clone()) {
                        let source = document.source.clone();
                        let component = document.component.clone();
                        queue.push_back((
                            CssDocument::embedded(id, source, component, html, element),
                            ancestors.clone(),
                        ));
                    }
                    continue;
                }
                EmbeddedDocument::Address(reference) => reference,
            };
            let Ok(Some(route)) = local_target(&document.source, reference) else {
                continue;
            };
            if (!route.ends_with(".html") && !route.ends_with(".htm")) || ancestors.contains(&route)
            {
                continue;
            }
            let current = aliases.get(&route).unwrap_or(&route).clone();
            let id = [current, frame_chain(&element.regions, &element.owner)];
            if !visited.insert(id.clone()) {
                continue;
            }
            let Some(bytes) = memo.read(side, &route)? else {
                continue;
            };
            let mut ancestors = ancestors.clone();
            ancestors.push(route.clone());
            let component = match &element.owner {
                EvidenceOwner::Entry => None,
                EvidenceOwner::Component { path } => Some(path.clone()),
            };
            let html = String::from_utf8_lossy(&bytes);
            queue.push_back((
                CssDocument::embedded(id, route, component, &html, element),
                ancestors,
            ));
        }
        documents.push(document);
    }
    Ok(documents)
}

/// One document for each route and frame chain. Linked CSS attribution reads only the frame
/// owner and the path and root flag of each region, so frames that agree on these share one
/// document, and both sides pair by the same key. A top-level entry frame has an empty chain.
fn frame_chain(regions: &ContainmentPath, owner: &EvidenceOwner) -> String {
    let mut chain = String::new();
    if regions.is_empty() && *owner == EvidenceOwner::Entry {
        return chain;
    }
    if let EvidenceOwner::Component { path } = owner {
        chain.push_str(path);
    }
    for region in regions.iter() {
        chain.push('\u{1f}');
        chain.push_str(&region.path);
        chain.push(if region.root { '!' } else { '.' });
    }
    chain
}
