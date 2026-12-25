//! Share one reader context across all rule comparisons in a document pair.

use std::collections::{BTreeMap, BTreeSet};

use mokly_css::document_readers::DocumentReaders;
use mokly_css::match_tree::MatchTree;
use mokly_css::rule_matching::{DocumentMatching, match_document};
use mokly_css::rules::RuleDiff;
use mokly_model::review_affected::ReviewSide;

use crate::comparison_resources::Resources;
use crate::css_documents::{self, CssDocument, RootDocument};
use crate::error::Result;
use crate::resource_memo::ResourceMemo;
use crate::resource_pairing::StylePlace;

use super::readers;

/// A document of each side, or of one side only, by its position in the list of the side.
pub(crate) type DocumentPair = [Option<usize>; 2];

/// A stylesheet that one document loads: the side, the position of the document, and the route.
pub(crate) type LoadedSheet = (usize, usize, String);

pub(crate) struct DocumentCss<'a> {
    pub(crate) memo: &'a dyn ResourceMemo,
    documents: [Vec<CssDocument<'a>>; 2],
    /// The position of each document by its identity.
    positions: [BTreeMap<[String; 2], usize>; 2],
    /// The positions of the documents of each source route.
    sources: [BTreeMap<String, Vec<usize>>; 2],
    readers: BTreeMap<DocumentPair, DocumentReaders>,
}

impl<'a> DocumentCss<'a> {
    /// Moves only inspect owned rules in the root document.
    pub(crate) fn root_pair(memo: &'a dyn ResourceMemo, roots: [RootDocument<'a>; 2]) -> Self {
        Self {
            memo,
            documents: roots.map(|root| CssDocument::from_root(root).into_iter().collect()),
            positions: Default::default(),
            sources: Default::default(),
            readers: BTreeMap::new(),
        }
    }

    pub(crate) fn collect(
        memo: &'a dyn ResourceMemo,
        [before, after]: [RootDocument<'a>; 2],
        resources: &Resources,
    ) -> Result<Self> {
        let documents = [
            css_documents::collect(
                memo,
                ReviewSide::Before,
                before,
                &resources.before,
                &resources.pairs.aliases,
            )?,
            css_documents::collect(
                memo,
                ReviewSide::After,
                after,
                &resources.after,
                &BTreeMap::new(),
            )?,
        ];
        let positions = documents.each_ref().map(|documents| {
            let documents = documents.iter().enumerate();
            documents
                .map(|(index, document)| (document.id.clone(), index))
                .collect()
        });
        let sources = documents.each_ref().map(|documents| {
            let mut sources = BTreeMap::<_, Vec<_>>::new();
            for (index, document) in documents.iter().enumerate() {
                sources
                    .entry(document.source.clone())
                    .or_default()
                    .push(index);
            }
            sources
        });
        Ok(Self {
            memo,
            documents,
            positions,
            sources,
            readers: BTreeMap::new(),
        })
    }

    /// The views themselves.
    pub(crate) fn root(&self) -> DocumentPair {
        self.documents
            .each_ref()
            .map(|documents| (!documents.is_empty()).then_some(0))
    }

    /// The documents that load either stylesheet, each with its counterpart in the other view.
    pub(crate) fn contexts(&self, sheets: [&str; 2]) -> BTreeSet<DocumentPair> {
        let mut contexts = BTreeSet::new();
        for (side, sheet) in sheets.into_iter().enumerate() {
            for (index, document) in self.documents[side].iter().enumerate() {
                if document.sheets.contains(sheet) {
                    let mut pair =
                        [0, 1].map(|side| self.positions[side].get(&document.id).copied());
                    pair[side] = Some(index);
                    contexts.insert(pair);
                }
            }
        }
        contexts
    }

    /// The documents that load the two stylesheets at their place, paired by their place in the
    /// view. A document that no document of the other view matches stands alone. When no pair
    /// loads both stylesheets, the documents changed their places, and each one stands alone.
    pub(crate) fn placed(&self, place: &StylePlace) -> BTreeSet<DocumentPair> {
        let documents = [0, 1].map(|side| self.at(side, place));
        let chains = documents.iter().flat_map(BTreeMap::keys);
        let mut pairs: BTreeSet<_> = chains
            .filter_map(|chain| {
                let pair = documents.each_ref().map(|documents| documents.get(chain));
                let load = pair.iter().flatten().all(|(_, loads)| *loads);
                load.then(|| pair.map(|document| document.map(|(index, _)| *index)))
            })
            .collect();
        if pairs.is_empty() {
            for (side, documents) in documents.into_iter().enumerate() {
                for (index, _) in documents.into_values().filter(|(_, loads)| *loads) {
                    let mut pair = [None; 2];
                    pair[side] = Some(index);
                    pairs.insert(pair);
                }
            }
        }
        pairs
    }

    /// The documents of one side at a place, by their place in the view. Each one tells whether it
    /// loads the stylesheet.
    fn at(&self, side: usize, place: &StylePlace) -> BTreeMap<&str, (usize, bool)> {
        let sheet = [&place.before, &place.after][side];
        let indexes = self.sources[side].get(&place.documents.routes[side]);
        indexes
            .into_iter()
            .flatten()
            .map(|index| (*index, &self.documents[side][*index]))
            .filter(|(_, document)| document.component == place.documents.component)
            .map(|(index, document)| {
                let loads = document.sheets.contains(sheet);
                (document.id[1].as_str(), (index, loads))
            })
            .collect()
    }

    /// The stylesheets that the two documents load themselves.
    pub(crate) fn loaded(&self, pair: DocumentPair, sheets: [&str; 2]) -> Vec<LoadedSheet> {
        (0..2)
            .filter_map(|side| {
                let index = pair[side]?;
                self.documents[side][index]
                    .sheets
                    .contains(sheets[side])
                    .then(|| (side, index, sheets[side].to_owned()))
            })
            .collect()
    }

    pub(crate) fn trees(&self, pair: DocumentPair) -> [Option<&MatchTree>; 2] {
        self.pair(pair)
            .map(|document| document.map(|document| document.tree.as_ref()))
    }

    pub(crate) fn matching(&mut self, pair: DocumentPair, diff: &RuleDiff) -> DocumentMatching {
        if diff.has_token_changes() && !self.readers.contains_key(&pair) {
            let mut readers = DocumentReaders::new(self.trees(pair));
            let [before, after] = self.pair(pair);
            for (side, document) in [(ReviewSide::Before, before), (ReviewSide::After, after)] {
                if let Some(document) = document {
                    readers::add(&mut readers, document, self.memo, side);
                }
            }
            self.readers.insert(pair, readers);
        }
        let [before, after] = self.trees(pair);
        match_document(
            diff,
            before,
            after,
            self.readers
                .get(&pair)
                .unwrap_or(&DocumentReaders::default()),
        )
    }

    fn pair(&self, pair: DocumentPair) -> [Option<&CssDocument<'_>>; 2] {
        [0, 1].map(|side| pair[side].map(|index| &self.documents[side][index]))
    }
}
