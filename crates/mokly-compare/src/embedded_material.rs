//! The canonical form of an `<iframe srcdoc>` document inside the view that holds it.

use std::sync::OnceLock;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_html::embeds::{self, EmbeddedDocument};
use mokly_html::parse;
use mokly_html::tree::Element;
use mokly_model::material::digest;

use crate::material::{Material, Projection, canonical};
use crate::material_traits;

/// The nested `srcdoc` documents that the canonical form reads. Each one repeats the text of
/// every document inside it, so a deeper value compares as text and costs no more parses.
pub(crate) const MAX_DEPTH: usize = 8;

/// How the canonical form of a `srcdoc` document writes its URLs.
#[derive(Clone, Copy, Default)]
pub(crate) enum Addresses {
    /// Each local URL is its catalogue route.
    #[default]
    Resolved,
    /// A base URL decides what each URL names, so each URL keeps its text.
    Written,
    /// No URL counts, for a hash that equal documents share at any two routes.
    Omitted,
}

/// The place of a `srcdoc` document in its view.
#[derive(Clone, Default)]
pub(crate) struct Embedding {
    pub(crate) depth: usize,
    pub(crate) addresses: Addresses,
}

/// One `srcdoc` value. Its document is parsed only when the text does not decide equality.
pub(crate) struct Embedded {
    text: String,
    projection: Projection,
    depth: usize,
    nodes: OnceLock<Vec<Material>>,
    outline: OnceLock<Vec<Material>>,
}

impl Embedded {
    /// The document of an `<iframe srcdoc>`, or none for every other element.
    pub(crate) fn of(element: &Element, holder: &Projection) -> Option<Self> {
        let Some(EmbeddedDocument::Inline(text)) =
            embeds::embedded_document(&element.namespace, &element.name, &|name| element.get(name))
        else {
            return None;
        };
        let (depth, addresses) = match &holder.embedding {
            Some(outer) => (outer.depth + 1, outer.addresses),
            None if holder.based => (1, Addresses::Written),
            None => (1, Addresses::Resolved),
        };
        Some(Self {
            text: text.into(),
            projection: Projection {
                resources: holder.resources.clone(),
                route: holder.route.clone(),
                embedding: Some(Embedding { depth, addresses }),
                ..Projection::default()
            },
            depth,
            nodes: OnceLock::new(),
            outline: OnceLock::new(),
        })
    }

    /// Equal text of two outermost values. A move leaves such a value as it was, also when a
    /// relative URL in it now names another file.
    pub(crate) fn same_text(&self, other: &Self) -> bool {
        self.depth == 1 && self.text == other.text
    }

    /// The text of a value past `MAX_DEPTH`, which has no canonical form.
    pub(crate) fn unread_text(&self) -> Option<&str> {
        (self.depth > MAX_DEPTH).then_some(&self.text)
    }

    pub(crate) fn nodes(&self) -> &[Material] {
        self.nodes.get_or_init(|| self.read(None))
    }

    /// The document without its URLs. Two equal values always have equal outlines.
    pub(crate) fn outline(&self) -> &[Material] {
        self.outline
            .get_or_init(|| self.read(Some(Addresses::Omitted)))
    }

    fn read(&self, addresses: Option<Addresses>) -> Vec<Material> {
        if self.depth > MAX_DEPTH {
            return Vec::new();
        }
        let nodes = parse::html(DeliveredHtml::srcdoc(&self.text));
        let mut projection = self.projection.clone();
        if let Some(embedding) = &mut projection.embedding {
            if let Some(addresses) = addresses {
                embedding.addresses = addresses;
            } else if embeds::first_base_href(&nodes).is_some() {
                embedding.addresses = Addresses::Written;
            }
        }
        canonical(&nodes, &projection)
    }
}

/// The outermost `srcdoc` values of the views of one entry. Many entries can differ only in the
/// files that these values name, and the move hash does not tell them apart.
#[derive(Default)]
pub(crate) struct EntryValues {
    /// Whether the entry holds an ignore region. The regions of a pair then decide which values
    /// count, so these values tell nothing.
    pub(crate) ignores: bool,
    values: Vec<(String, String)>,
}

impl EntryValues {
    /// Add the values of one view, whose projection gives each file as its digest.
    pub(crate) fn add(&mut self, nodes: &[Material]) {
        let mut pending: Vec<_> = nodes.iter().rev().collect();
        while let Some(node) = pending.pop() {
            if let Material::Embedded(document) = node {
                self.values.push((
                    digest(document.text.as_bytes()),
                    material_traits::hash(document.nodes(), Embedded::nodes),
                ));
            } else {
                pending.extend(node.children().iter().rev());
            }
        }
    }

    /// Whether the exact comparison of two entries with one move hash can still find them equal.
    pub(crate) fn can_equal(&self, other: &Self) -> bool {
        self.ignores
            || other.ignores
            || self.values.len() != other.values.len()
            || self
                .values
                .iter()
                .zip(&other.values)
                .all(|(left, right)| left.0 == right.0 || left.1 == right.1)
    }
}

#[cfg(test)]
#[path = "_tests_/embedded_material_tests.rs"]
mod embedded_material_tests;
