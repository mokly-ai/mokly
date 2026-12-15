//! The view comparison's facts about each before document, by its before route.

use std::collections::BTreeMap;

use mokly_compare::comparison_types::ComparisonResult;

/// Byte equality of the before documents by route.
#[derive(Default)]
pub(crate) struct DocumentFacts<'a> {
    routes: BTreeMap<&'a str, bool>,
}

impl<'a> DocumentFacts<'a> {
    /// Index each document record of the comparison by its before route. When two
    /// records share a route, its document is equal only when both records prove it.
    pub(crate) fn new(result: &'a ComparisonResult) -> Self {
        let mut routes = BTreeMap::new();
        for document in result.entries.iter().flat_map(|entry| &entry.documents) {
            let Some(route) = document.before_route.as_deref() else {
                continue;
            };
            routes
                .entry(route)
                .and_modify(|known| *known &= document.same_document)
                .or_insert(document.same_document);
        }
        Self { routes }
    }

    /// Whether the comparison proved equal bytes for this before route.
    pub(crate) fn same_document(&self, route: &str) -> bool {
        self.routes.get(route).copied().unwrap_or(false)
    }
}
