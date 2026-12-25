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
    readers: BTreeMap<DocumentPair, DocumentReaders>,
}

impl<'a> DocumentCss<'a> {
    /// Moves only inspect owned rules in the root document.
    pub(crate) fn root_pair(memo: &'a dyn ResourceMemo, roots: [RootDocument<'a>; 2]) -> Self {
        Self {
            memo,
            documents: roots.map(|root| CssDocument::from_root(root).into_iter().collect()),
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
        Ok(Self {
            memo,
            documents,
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
        let [before, after] = &self.documents;
        let position = |documents: &[CssDocument<'_>], like: &CssDocument<'_>| {
            documents.iter().position(|document| document.id == like.id)
        };
        let left = self
            .loading(0, sheets[0])
            .map(|index| [Some(index), position(after, &before[index])]);
        let right = self
            .loading(1, sheets[1])
            .map(|index| [position(before, &after[index]), Some(index)]);
        left.chain(right).collect()
    }

    /// The documents that load a stylesheet at its place, each one alone. Both views load the
    /// place, so the two documents together show each match.
    pub(crate) fn placed(&self, place: &StylePlace) -> BTreeSet<DocumentPair> {
        let sheets = [&place.before, &place.after];
        let mut contexts = BTreeSet::new();
        for side in 0..2 {
            for index in self.loading(side, sheets[side]) {
                let document = &self.documents[side][index];
                if document.source == place.documents.routes[side]
                    && document.component == place.documents.component
                {
                    let mut context = [None; 2];
                    context[side] = Some(index);
                    contexts.insert(context);
                }
            }
        }
        contexts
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

    fn loading(&self, side: usize, sheet: &str) -> impl Iterator<Item = usize> {
        self.documents[side]
            .iter()
            .enumerate()
            .filter(move |(_, document)| document.sheets.contains(sheet))
            .map(|(index, _)| index)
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
