//! The canonical form of an `<iframe srcdoc>` document inside the view that holds it.

use std::sync::OnceLock;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_html::embeds::{self, EmbeddedDocument};
use mokly_html::parse;
use mokly_html::tree::{self, Element, Node};

use crate::material::{Material, Projection, canonical};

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
    /// Each URL is the digest of the file that it loads, or nothing. Documents with equal text
    /// share it at any two routes, unless their files differ.
    Digested,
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

    /// The document with digests as its URLs. Two values that prove an identical move always
    /// have equal outlines.
    pub(crate) fn outline(&self) -> &[Material] {
        self.outline
            .get_or_init(|| self.read(Some(Addresses::Digested)))
    }

    fn read(&self, addresses: Option<Addresses>) -> Vec<Material> {
        if self.depth > MAX_DEPTH {
            return Vec::new();
        }
        let nodes = parse::html(DeliveredHtml::document(&self.text));
        let mut projection = self.projection.clone();
        if let Some(embedding) = &mut projection.embedding {
            if let Some(addresses) = addresses {
                embedding.addresses = addresses;
            } else if holds_base(&nodes) {
                embedding.addresses = Addresses::Written;
            }
        }
        canonical(&nodes, &projection)
    }
}

/// Whether a `<base href>` can decide what the URLs of a document name.
pub(crate) fn holds_base(nodes: &[Node]) -> bool {
    tree::walk(nodes).any(|node| {
        matches!(node, Node::Element(element)
            if element.name == "base" && element.get("href").is_some())
    })
}

#[cfg(test)]
#[path = "_tests_/embedded_material_tests.rs"]
mod embedded_material_tests;
