//! The one list of the style sources of a document side, for changed stylesheets and token readers.

use std::borrow::Cow;
use std::collections::BTreeSet;

use mokly_css::syntax;
use mokly_graph::urls::local_target;
use mokly_html::embeds;
use mokly_html::tree::{Element, Node, RegionKind};
use mokly_model::review_affected::ReviewSide;

use crate::error::Result;
use crate::resource_memo::ResourceMemo;

/// CSS that applies to one document.
pub(crate) enum StyleSource<'a> {
    /// The route of a stylesheet that a link or the `@import` of a `<style>` element names.
    Sheet(String),
    /// The text of a `<style>` element.
    Style {
        text: Cow<'a, str>,
        ownerless_head: bool,
    },
}

/// The style sources of one document side, outside ignored content and `template` elements.
#[derive(Default)]
pub(crate) struct StyleSources<'a> {
    pub(crate) entries: Vec<StyleSource<'a>>,
    /// SVG files that `use` elements copy into the document.
    pub(crate) uses: BTreeSet<String>,
    /// Whether the document holds CSS or live content that the list leaves out.
    pub(crate) incomplete: bool,
}

/// Every stylesheet that a document reaches, `@import` chains included.
#[derive(Clone, Default)]
pub(crate) struct Sheets {
    /// Each route once, in the order that the walks found it.
    routes: Vec<String>,
    seen: BTreeSet<String>,
    /// Whether an `@import` names no local file.
    pub(crate) incomplete: bool,
}

impl Sheets {
    pub(crate) fn routes(&self) -> &[String] {
        &self.routes
    }

    pub(crate) fn contains(&self, route: &str) -> bool {
        self.seen.contains(route)
    }

    /// Add stylesheets and the `@import` chain that the comparison validated for each `.css` file.
    /// The content of another file stays unread, because no view depends on it.
    pub(crate) fn follow(
        &mut self,
        memo: &dyn ResourceMemo,
        side: ReviewSide,
        mut pending: Vec<String>,
    ) -> Result<()> {
        while let Some(route) = pending.pop() {
            if self.seen.contains(&route) {
                continue;
            }
            let fact = memo.fact(side, &route)?;
            self.incomplete |= fact.unresolved_import;
            pending.extend(fact.imports);
            self.seen.insert(route.clone());
            self.routes.push(route);
        }
        Ok(())
    }
}

#[derive(Clone, Copy, Default)]
struct Position {
    head: bool,
    template: bool,
    ignored: bool,
}

impl<'a> StyleSources<'a> {
    /// Read the sources in document order. Only the ignore regions in `ignored` hide content.
    pub(crate) fn read(nodes: &'a [Node], source: &str, ignored: &BTreeSet<String>) -> Self {
        let mut sources = Self::default();
        let mut pending: Vec<_> = nodes
            .iter()
            .rev()
            .map(|node| (node, Position::default()))
            .collect();
        while let Some((node, position)) = pending.pop() {
            let position = match node {
                Node::Region { region, .. } => Position {
                    ignored: position.ignored
                        || matches!(&region.kind, RegionKind::Ignore { id, .. } if ignored.contains(id)),
                    ..position
                },
                Node::Element(element) => {
                    sources.add(element, source, position);
                    Position {
                        head: position.head || element.name == "head",
                        template: position.template || element.name == "template",
                        ..position
                    }
                }
                _ => continue,
            };
            pending.extend(node.children().iter().rev().map(|node| (node, position)));
        }
        sources
    }

    /// Detach the sources from the nodes of a document that the evidence parsed itself.
    pub(crate) fn into_owned(self) -> StyleSources<'static> {
        StyleSources {
            entries: self
                .entries
                .into_iter()
                .map(|entry| match entry {
                    StyleSource::Sheet(route) => StyleSource::Sheet(route),
                    StyleSource::Style {
                        text,
                        ownerless_head,
                    } => StyleSource::Style {
                        text: Cow::Owned(text.into_owned()),
                        ownerless_head,
                    },
                })
                .collect(),
            uses: self.uses,
            incomplete: self.incomplete,
        }
    }

    /// The stylesheets that the document names directly.
    pub(crate) fn named_sheets(&self) -> Vec<String> {
        self.entries
            .iter()
            .filter_map(|entry| match entry {
                StyleSource::Sheet(route) => Some(route.clone()),
                StyleSource::Style { .. } => None,
            })
            .collect()
    }

    fn add(&mut self, element: &'a Element, source: &str, position: Position) {
        if element.name == "style" {
            if embeds::holds_css(element) {
                self.add_style(element, source, position);
            }
        } else if stylesheet_link(element) {
            self.add_link(element, source, position);
        } else if !position.ignored && !position.template {
            self.add_live_content(element, source);
        }
    }

    fn add_style(&mut self, element: &'a Element, source: &str, position: Position) {
        if position.ignored || position.template {
            self.incomplete = true;
            return;
        }
        let text = match element.children.as_slice() {
            [Node::Text(text)] => Cow::Borrowed(text.as_str()),
            children => children
                .iter()
                .filter_map(|node| match node {
                    Node::Text(text) => Some(text.as_str()),
                    _ => None,
                })
                .collect(),
        };
        for import in syntax::imports(&text) {
            self.add_sheet(local_target(source, &import.value).ok().flatten());
        }
        self.entries.push(StyleSource::Style {
            text,
            ownerless_head: position.head
                && element.style_owners.as_ref().is_none_or(Vec::is_empty),
        });
    }

    fn add_link(&mut self, element: &Element, source: &str, position: Position) {
        if position.ignored {
            self.incomplete = true;
        } else if let Some(href) = element.get("href").filter(|href| !href.is_empty()) {
            if position.template {
                self.incomplete = true;
            } else {
                self.add_sheet(local_target(source, href).ok().flatten());
            }
        }
    }

    fn add_sheet(&mut self, target: Option<String>) {
        match target {
            Some(route) => self.entries.push(StyleSource::Sheet(route)),
            None => self.incomplete = true,
        }
    }

    /// A declarative shadow root renders content that the match tree leaves out, and an SVG
    /// `use` element can copy elements from another file.
    fn add_live_content(&mut self, element: &Element, source: &str) {
        self.incomplete |= element.name == "template"
            && element.get("shadowrootmode").is_some_and(|mode| {
                mode.eq_ignore_ascii_case("open") || mode.eq_ignore_ascii_case("closed")
            });
        if element.name == "use"
            && let Some(href) = element.get("href").or_else(|| element.get("xlink:href"))
            && !href.is_empty()
            && !href.starts_with('#')
        {
            match local_target(source, href) {
                Ok(Some(route)) => {
                    self.uses.insert(route);
                }
                _ => self.incomplete = true,
            }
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
