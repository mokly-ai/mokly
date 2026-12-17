//! Read delivered style elements and stylesheet links for token tracing only.

use std::collections::{BTreeMap, BTreeSet};

use mokly_css::document_readers::DocumentReaders;
use mokly_css::syntax;
use mokly_graph::urls::local_target;
use mokly_html::tree::{Element, Node, RegionKind};
use mokly_model::review_affected::ReviewSide;

use crate::comparison_resources::css_urls;
use crate::css_documents::CssDocument;
use crate::inline_styles::faces;
use crate::resource_memo::ResourceMemo;

pub(crate) fn add(
    readers: &mut DocumentReaders,
    document: &CssDocument<'_>,
    memo: &dyn ResourceMemo,
    side: ReviewSide,
    aliases: &BTreeMap<String, String>,
) {
    let mut linked = BTreeSet::new();
    for element in document
        .tree
        .elements
        .iter()
        .filter(|element| !element.ignored)
    {
        if element.name == "link"
            && element
                .attributes
                .get("rel")
                .is_some_and(|rel| stylesheet(rel))
            && let Some(href) = element
                .attributes
                .get("href")
                .filter(|href| !href.is_empty())
        {
            add_link(&document.source, href, readers, &mut linked);
        }
    }
    for text in elements(document, readers) {
        imports(&text, &document.source, readers, &mut linked);
        readers.add_sheet(memo.parse(text.as_bytes()));
    }
    let mut visited = BTreeSet::new();
    while let Some(route) = linked.pop_first() {
        if !visited.insert(route.clone()) {
            continue;
        }
        let Ok(Some(bytes)) = memo.read(side, &route) else {
            readers.mark_incomplete();
            continue;
        };
        if let Ok(text) = str::from_utf8(&bytes) {
            imports(text, &route, readers, &mut linked);
        }
        readers.add_sheet(memo.parse(&css_urls(&bytes, &route, aliases)));
    }
}

fn elements(document: &CssDocument<'_>, readers: &mut DocumentReaders) -> BTreeSet<String> {
    let mut sources = BTreeSet::new();
    let mut pending: Vec<_> = document
        .nodes
        .iter()
        .map(|node| (node, false, false))
        .collect();
    while let Some((node, head, template)) = pending.pop() {
        match node {
            Node::Region { region, children }
                if !matches!(region.kind, RegionKind::Ignore { .. }) =>
            {
                pending.extend(children.iter().map(|node| (node, head, template)));
            }
            Node::Element(element) if element.name == "style" => {
                if template {
                    readers.mark_incomplete();
                    continue;
                }
                let mut text: String = element
                    .children
                    .iter()
                    .filter_map(|node| {
                        if let Node::Text(text) = node {
                            Some(text.as_str())
                        } else {
                            None
                        }
                    })
                    .collect();
                if head && element.style_owners.as_ref().is_none_or(Vec::is_empty) {
                    text.push('\n');
                    text = faces(&text, &document.source);
                }
                sources.insert(text);
            }
            Node::Element(element) if template && stylesheet_link(element) => {
                readers.mark_incomplete();
            }
            Node::Element(element) => pending.extend(element.children.iter().map(|node| {
                (
                    node,
                    head || element.name == "head",
                    template || element.name == "template",
                )
            })),
            _ => {}
        }
    }
    sources
}

fn stylesheet_link(element: &Element) -> bool {
    element.name == "link"
        && element.get("rel").is_some_and(stylesheet)
        && element.get("href").is_some_and(|href| !href.is_empty())
}

fn stylesheet(rel: &str) -> bool {
    rel.split_ascii_whitespace()
        .any(|value| value.eq_ignore_ascii_case("stylesheet"))
}

fn imports(text: &str, source: &str, readers: &mut DocumentReaders, linked: &mut BTreeSet<String>) {
    for reference in syntax::references(text)
        .into_iter()
        .filter(|reference| reference.import)
    {
        add_link(source, &reference.value, readers, linked);
    }
}

fn add_link(
    source: &str,
    href: &str,
    readers: &mut DocumentReaders,
    linked: &mut BTreeSet<String>,
) {
    match local_target(source, href) {
        Ok(Some(route)) => {
            linked.insert(route);
        }
        _ => readers.mark_incomplete(),
    }
}
