//! Read delivered style elements and stylesheet links for token tracing.

use std::collections::BTreeSet;

use mokly_css::document_readers::DocumentReaders;
use mokly_css::syntax::{self, Reference};
use mokly_graph::urls::local_target;
use mokly_html::tree::{Element, Node, RegionKind};
use mokly_model::review_affected::ReviewSide;

use crate::css_documents::CssDocument;
use crate::inline_styles::name_faces;
use crate::resource_memo::ResourceMemo;

pub(crate) fn add(
    readers: &mut DocumentReaders,
    document: &CssDocument<'_>,
    memo: &dyn ResourceMemo,
    side: ReviewSide,
) {
    let mut linked = BTreeSet::new();
    let mut uses = BTreeSet::new();
    for (mut text, ownerless_head) in elements(document, readers, &mut linked, &mut uses) {
        let references = syntax::references(&text);
        imports(&references, &document.source, readers, &mut linked);
        if ownerless_head {
            name_faces(&mut text, &document.source, &references);
        }
        readers.add_sheet(memo.parse(text.as_bytes()));
    }
    if uses
        .into_iter()
        .any(|route| reads_tokens(memo, side, &route))
    {
        readers.mark_incomplete();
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
        if route.ends_with(".css") {
            match memo.fact(side, &route) {
                Ok(fact) => {
                    linked.extend(fact.imports);
                    if fact.unresolved_import {
                        readers.mark_incomplete();
                    }
                }
                Err(_) => readers.mark_incomplete(),
            }
        } else if let Ok(text) = str::from_utf8(&bytes) {
            imports(&syntax::references(text), &route, readers, &mut linked);
        }
        readers.add_sheet(memo.parse(&bytes));
    }
}

#[derive(Clone, Copy, Default)]
struct Position {
    head: bool,
    template: bool,
    ignored: bool,
}

/// Whether an SVG file that a `use` element copies into the document can read a token. Tracing
/// does not read its elements, so any `var(` in its text, or an unreadable file, leaves its
/// readers unknown.
fn reads_tokens(memo: &dyn ResourceMemo, side: ReviewSide, route: &str) -> bool {
    let Ok(Some(bytes)) = memo.read(side, route) else {
        return true;
    };
    bytes
        .windows(4)
        .any(|window| window.eq_ignore_ascii_case(b"var("))
}

/// Collect inline sources, local links, and external `use` files from the same document walk.
fn elements(
    document: &CssDocument<'_>,
    readers: &mut DocumentReaders,
    linked: &mut BTreeSet<String>,
    uses: &mut BTreeSet<String>,
) -> BTreeSet<(String, bool)> {
    let mut sources = BTreeSet::new();
    let mut pending: Vec<_> = document
        .nodes
        .iter()
        .map(|node| (node, Position::default()))
        .collect();
    while let Some((node, position)) = pending.pop() {
        match node {
            Node::Region { region, children } => {
                let position = Position {
                    ignored: position.ignored || matches!(region.kind, RegionKind::Ignore { .. }),
                    ..position
                };
                pending.extend(children.iter().map(|node| (node, position)));
            }
            Node::Element(element) if element.name == "style" => {
                if position.ignored || position.template {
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
                let ownerless_head =
                    position.head && element.style_owners.as_ref().is_none_or(Vec::is_empty);
                if ownerless_head {
                    text.push('\n');
                }
                sources.insert((text, ownerless_head));
            }
            Node::Element(element) if stylesheet_link(element) => {
                if position.ignored {
                    readers.mark_incomplete();
                } else if let Some(href) = element.get("href").filter(|href| !href.is_empty()) {
                    if position.template {
                        readers.mark_incomplete();
                    } else {
                        add_link(&document.source, href, readers, linked);
                    }
                }
            }
            Node::Element(element) => {
                if !position.ignored && !position.template {
                    live_content_outside_the_tree(element, &document.source, readers, uses);
                }
                let position = Position {
                    head: position.head || element.name == "head",
                    template: position.template || element.name == "template",
                    ..position
                };
                pending.extend(element.children.iter().map(|node| (node, position)));
            }
            _ => {}
        }
    }
    sources
}

/// A declarative shadow root renders content that the match tree leaves out, and an SVG `use`
/// element can copy elements from another file. Keep their readers unknown.
fn live_content_outside_the_tree(
    element: &Element,
    source: &str,
    readers: &mut DocumentReaders,
    uses: &mut BTreeSet<String>,
) {
    if element.name == "template"
        && element.get("shadowrootmode").is_some_and(|mode| {
            mode.eq_ignore_ascii_case("open") || mode.eq_ignore_ascii_case("closed")
        })
    {
        readers.mark_incomplete();
    }
    if element.name == "use"
        && let Some(href) = element.get("href").or_else(|| element.get("xlink:href"))
        && !href.is_empty()
        && !href.starts_with('#')
    {
        match local_target(source, href) {
            Ok(Some(route)) => {
                uses.insert(route);
            }
            _ => readers.mark_incomplete(),
        }
    }
}

fn stylesheet_link(element: &Element) -> bool {
    element.name == "link"
        && element.get("rel").is_some_and(|rel| {
            rel.split_ascii_whitespace()
                .any(|value| value.eq_ignore_ascii_case("stylesheet"))
        })
}

fn imports(
    references: &[Reference],
    source: &str,
    readers: &mut DocumentReaders,
    linked: &mut BTreeSet<String>,
) {
    for reference in references.iter().filter(|reference| reference.import) {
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
