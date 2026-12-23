//! Trace changed names through the stylesheet and attribute readers of one document pair.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_model::review_affected::ReviewSide;

use crate::match_tree::MatchTree;
use crate::parsed_cache::ParsedSheet;
use crate::reader_index::ReaderIndex;
use crate::rule_matching::ElementMatch;
use crate::rules::{ParsedCss, Rule};
use crate::token_references::DeclarationReaders;

/// Reader sources shared by every changed stylesheet examined on one document pair.
#[derive(Default)]
pub struct DocumentReaders {
    sheets: Vec<Arc<ParsedSheet>>,
    attributes: [ReaderIndex; 2],
    incomplete: bool,
}

pub(crate) struct Trace<'a> {
    pub(crate) rules: Vec<&'a Rule>,
    pub(crate) attributes: Vec<ElementMatch>,
}

impl DocumentReaders {
    /// Index the style attributes on both sides, skipping ignored elements.
    pub fn new(trees: [Option<&MatchTree>; 2]) -> Self {
        Self {
            attributes: trees.map(style_attributes),
            ..Self::default()
        }
    }

    /// Include a parsed source from either side of the document.
    pub fn add_sheet(&mut self, sheet: Arc<ParsedSheet>) {
        if matches!(sheet.rules(), ParsedCss::Failed(_)) {
            self.mark_incomplete();
        } else if !sheet.readers.is_empty()
            && !self.sheets.iter().any(|item| Arc::ptr_eq(item, &sheet))
        {
            self.sheets.push(sheet);
        }
    }

    /// Keep token changes when the document has a source the analysis could not read.
    pub fn mark_incomplete(&mut self) {
        self.incomplete = true;
    }

    pub(crate) fn trace<'a>(&'a self, names: &'a [String]) -> Option<Trace<'a>> {
        let indices = || {
            self.sheets
                .iter()
                .map(|sheet| &sheet.readers)
                .chain(&self.attributes)
        };
        if self.incomplete || indices().any(|index| index.unreadable) {
            return None;
        }
        let mut seen: BTreeSet<_> = names.iter().map(String::as_str).collect();
        let mut pending: Vec<_> = seen.iter().copied().collect();
        let mut matches = BTreeSet::new();
        while let Some(name) = pending.pop() {
            for (source, index) in indices().enumerate() {
                if index.opaque.contains(name) {
                    return None;
                }
                if let Some(readers) = index.names.get(name) {
                    matches.extend(readers.targets.iter().map(|target| (source, *target)));
                    pending.extend(
                        readers.aliases.iter().filter_map(|alias| {
                            seen.insert(alias.as_str()).then_some(alias.as_str())
                        }),
                    );
                }
            }
        }
        let mut trace = Trace {
            rules: Vec::new(),
            attributes: Vec::new(),
        };
        for (source, index) in matches {
            if let Some(sheet) = self.sheets.get(source) {
                if let ParsedCss::Rules(rules) = sheet.rules()
                    && let Some(rule) = rules.get(index)
                {
                    trace.rules.push(rule);
                }
            } else {
                trace.attributes.push(ElementMatch {
                    side: [ReviewSide::Before, ReviewSide::After][source - self.sheets.len()],
                    element: index,
                });
            }
        }
        Some(trace)
    }
}

fn style_attributes(tree: Option<&MatchTree>) -> ReaderIndex {
    let mut index = ReaderIndex::default();
    for (element, node) in tree
        .into_iter()
        .flat_map(|tree| tree.elements.iter().enumerate())
    {
        if !node.ignored
            && let Some(value) = node.attributes.get("style")
        {
            let mut readers = DeclarationReaders::default();
            readers.scan(value);
            index.add(element, readers);
        }
    }
    index
}
