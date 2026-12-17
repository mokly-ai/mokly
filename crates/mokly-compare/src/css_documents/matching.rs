//! Share one reader context across all rule comparisons in a document pair.

use std::collections::{BTreeMap, BTreeSet};

use mokly_css::document_readers::DocumentReaders;
use mokly_css::match_tree::MatchTree;
use mokly_css::rule_matching::{DocumentMatching, match_document};
use mokly_css::rules::RuleDiff;
use mokly_model::review_affected::ReviewSide;

use crate::css_documents::{self, CssDocument, RootDocument};
use crate::error::Result;
use crate::resource_memo::ResourceMemo;

use super::readers;

pub(crate) struct DocumentCss<'a> {
    pub(crate) memo: &'a dyn ResourceMemo,
    documents: [Vec<CssDocument<'a>>; 2],
    aliases: &'a BTreeMap<String, String>,
    readers: BTreeMap<String, DocumentReaders>,
}

impl<'a> DocumentCss<'a> {
    /// Moves only inspect owned rules in the root document.
    pub(crate) fn root_pair(
        memo: &'a dyn ResourceMemo,
        roots: [RootDocument<'a>; 2],
        aliases: &'a BTreeMap<String, String>,
    ) -> Self {
        Self {
            memo,
            documents: roots.map(|root| CssDocument::from_root(root).into_iter().collect()),
            aliases,
            readers: BTreeMap::new(),
        }
    }

    pub(crate) fn collect(
        memo: &'a dyn ResourceMemo,
        [before, after]: [RootDocument<'a>; 2],
        aliases: &'a BTreeMap<String, String>,
    ) -> Result<Self> {
        Ok(Self {
            memo,
            documents: [
                css_documents::collect(memo, ReviewSide::Before, before, aliases)?,
                css_documents::collect(memo, ReviewSide::After, after, &BTreeMap::new())?,
            ],
            aliases,
            readers: BTreeMap::new(),
        })
    }

    pub(crate) fn contexts(&self, path: &str) -> BTreeSet<String> {
        self.documents
            .iter()
            .flatten()
            .filter(|document| document.stylesheets.contains(path))
            .map(|document| document.id.clone())
            .collect()
    }

    pub(crate) fn trees(&self, id: &str) -> [Option<&MatchTree>; 2] {
        self.pair(id)
            .map(|document| document.map(|document| document.tree.as_ref()))
    }

    pub(crate) fn matching(&mut self, id: &str, diff: &RuleDiff) -> DocumentMatching {
        if diff.has_token_changes() && !self.readers.contains_key(id) {
            let mut readers = DocumentReaders::new(self.trees(id));
            let [before, after] = self.pair(id);
            for (side, document, aliases) in [
                (ReviewSide::Before, before, self.aliases),
                (ReviewSide::After, after, &BTreeMap::new()),
            ] {
                if let Some(document) = document {
                    readers::add(&mut readers, document, self.memo, side, aliases);
                }
            }
            self.readers.insert(id.to_owned(), readers);
        }
        let [before, after] = self.trees(id);
        match_document(
            diff,
            before,
            after,
            self.readers.get(id).unwrap_or(&DocumentReaders::default()),
        )
    }

    fn pair(&self, id: &str) -> [Option<&CssDocument<'_>>; 2] {
        self.documents
            .each_ref()
            .map(|documents| documents.iter().find(|document| document.id == id))
    }
}
