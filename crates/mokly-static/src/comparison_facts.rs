//! The view comparison's facts about each before document, by its before route.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;

/// What the view comparison proved about one before document.
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq)]
pub(crate) struct DocumentFact {
    /// Both sides hold the route, and its two documents have the same bytes.
    pub(crate) same_document: bool,
    /// The before document holds an element that loads another document, or a
    /// `base` element.
    pub(crate) before_embed_markup: bool,
}

/// The facts of every compared before document. A route without a record has
/// the default fact, so the writer reads it and writes it.
#[derive(Default)]
pub(crate) struct DocumentFacts<'a> {
    routes: BTreeMap<&'a str, DocumentFact>,
}

impl<'a> DocumentFacts<'a> {
    /// Index each document record of the comparison by its before route. When two
    /// records share a route, its document is equal only when both records prove it,
    /// and it holds embed markup when either record found such an element.
    pub(crate) fn new(result: &'a ComparisonResult) -> Self {
        let mut routes = BTreeMap::new();
        for document in result.entries.iter().flat_map(|entry| &entry.documents) {
            let Some(route) = document.before_route.as_deref() else {
                continue;
            };
            let fact = DocumentFact {
                same_document: document.same_document,
                before_embed_markup: document.before_embed_markup,
            };
            routes
                .entry(route)
                .and_modify(|known: &mut DocumentFact| {
                    known.same_document &= fact.same_document;
                    known.before_embed_markup |= fact.before_embed_markup;
                })
                .or_insert(fact);
        }
        Self { routes }
    }

    /// The fact of one before route, or the default fact without a record.
    pub(crate) fn of(&self, route: &str) -> DocumentFact {
        self.routes.get(route).copied().unwrap_or_default()
    }
}
