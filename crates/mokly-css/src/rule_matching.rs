//! Changed rule matching and proof from each applicable token's readers.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::ControlFlow;

use mokly_model::review_affected::ReviewSide;

use crate::document_readers::DocumentReaders;
use crate::match_tree::MatchTree;
use crate::rules::{Rule, RuleChange, RuleDiff, RuleFailure};
use crate::selector_matching::SelectorMatcher;

/// Bound recursive :has() subtree matching with margin on a 2 MiB worker stack.
/// Measured dev frames use 288 bytes; an eightfold factor permits 910 levels.
/// Rounding down to 512 leaves room for selector matching and caller frames.
pub const MAX_HAS_TREE_DEPTH: usize = 512;

/// Actual element match, kept only until catalogue-wide attribution ends.
/// The index is local to the matched document's tree, so the match stays with that
/// document's result, and `attribution::observe` keeps its containing regions before the
/// tree is released. It is internal evidence and is never serialized.
#[derive(Clone, Debug)]
pub struct ElementMatch {
    /// Side of the original tree.
    pub side: ReviewSide,
    /// Tree-local element index.
    pub element: usize,
}

/// One serialized selector and its conservative matching outcome.
#[derive(Clone, Debug)]
pub struct SelectorMatch {
    /// Authored selector before substitution or broadening, or `[style]` for an attribute.
    pub selector: String,
    /// An unsupported or conservative construct prevented proof.
    pub unresolved: bool,
    /// Every potential matching element on both available sides of a resolved selector.
    /// An unresolved selector keeps none.
    pub elements: Vec<ElementMatch>,
}

/// Complete changed rule and retained match sets.
#[derive(Clone, Debug)]
pub struct MatchedRule {
    /// Original rule records, including both sides of edits.
    pub change: RuleChange,
    /// Definition or reader selector records in first occurrence order.
    pub selectors: Vec<SelectorMatch>,
}

/// Matching never reads files or emits classification records.
#[derive(Clone, Debug)]
pub enum DocumentMatching {
    /// Added, removed, then changed order, retaining ordinal order in each list.
    Resolved(Vec<MatchedRule>),
    /// Side-tagged whole-sheet failures without partial rule proof.
    Unresolved(Vec<RuleFailure>),
}

/// Match changed rules and trace token changes in the supplied document pair.
pub fn match_document(
    diff: &RuleDiff,
    before: Option<&MatchTree>,
    after: Option<&MatchTree>,
    readers: &DocumentReaders,
) -> DocumentMatching {
    let (added, removed, changed) = match diff {
        RuleDiff::Resolved {
            added,
            removed,
            changed,
        } => (added, removed, changed),
        RuleDiff::Unresolved(failures) => return DocumentMatching::Unresolved(failures.clone()),
    };
    let matcher = SelectorMatcher::new([before, after]);
    DocumentMatching::Resolved(
        added
            .iter()
            .chain(removed)
            .chain(changed)
            .map(|change| MatchedRule {
                change: change.clone(),
                selectors: match change.token_names() {
                    Some(names) => trace(change, names, readers, &matcher),
                    None => {
                        let mut records = Records::default();
                        records.add(
                            change.before.iter().chain(&change.after),
                            &matcher,
                            Mode::Change {
                                references: change.references_changed(),
                                custom: change.custom_changed(),
                            },
                        );
                        records.selectors
                    }
                },
            })
            .collect(),
    )
}

fn trace(
    change: &RuleChange,
    names: &[String],
    readers: &DocumentReaders,
    matcher: &SelectorMatcher<'_>,
) -> Vec<SelectorMatch> {
    let mut definitions = Records::default();
    definitions.add(
        change.before.iter().chain(&change.after),
        matcher,
        Mode::Definition,
    );
    let applicable = definitions
        .selectors
        .iter()
        .any(|selector| !selector.elements.is_empty());
    if !applicable {
        return definitions
            .selectors
            .into_iter()
            .filter(|selector| selector.unresolved)
            .collect();
    }
    let Some(trace) = readers.trace(names) else {
        return definitions
            .selectors
            .into_iter()
            .filter_map(|mut selector| {
                if selector.elements.is_empty() && !selector.unresolved {
                    return None;
                }
                selector.unresolved = true;
                selector.elements.clear();
                Some(selector)
            })
            .collect();
    };
    let mut records = Records::default();
    for selector in definitions
        .selectors
        .into_iter()
        .filter(|selector| selector.unresolved)
    {
        records.entry(&selector.selector).unresolved = true;
    }
    records.add(trace.rules.into_iter(), matcher, Mode::Reader);
    if !trace.attributes.is_empty() {
        records.entry("[style]").elements.extend(trace.attributes);
    }
    records.selectors
}

#[derive(Clone, Copy)]
enum Mode {
    Change { references: bool, custom: bool },
    Definition,
    Reader,
}

/// Preserve the first occurrence of each authored selector and share equal match work.
#[derive(Default)]
struct Records {
    selectors: Vec<SelectorMatch>,
    by_text: BTreeMap<String, usize>,
}

impl Records {
    fn entry(&mut self, text: &str) -> &mut SelectorMatch {
        let index = *self.by_text.entry(text.to_owned()).or_insert_with(|| {
            let index = self.selectors.len();
            self.selectors.push(SelectorMatch {
                selector: text.to_owned(),
                elements: Vec::new(),
                unresolved: false,
            });
            index
        });
        &mut self.selectors[index]
    }

    fn add<'a>(
        &mut self,
        rules: impl Iterator<Item = &'a Rule>,
        matcher: &SelectorMatcher<'_>,
        mode: Mode,
    ) {
        let mut seen = BTreeSet::new();
        for rule in rules {
            for original in selector_text(rule) {
                let record = self.entry(&original);
                if matches!(
                    mode,
                    Mode::Change {
                        references: true,
                        ..
                    }
                ) {
                    record.unresolved = true;
                    continue;
                }
                let Some(text) = matcher.resolve(rule, &original, matches!(mode, Mode::Definition))
                else {
                    record.unresolved = true;
                    continue;
                };
                if !seen.insert((original, text.clone())) {
                    continue;
                }
                if matcher
                    .visit(&text, |element| match mode {
                        Mode::Change { custom: true, .. } => {
                            record.unresolved = true;
                            ControlFlow::Break(())
                        }
                        Mode::Definition => {
                            record.elements.push(element);
                            ControlFlow::Break(())
                        }
                        _ => {
                            record.elements.push(element);
                            ControlFlow::Continue(())
                        }
                    })
                    .is_none()
                {
                    record.unresolved = true;
                }
            }
        }
    }
}

fn selector_text(rule: &Rule) -> Vec<String> {
    if !rule.selectors.is_empty() {
        return rule.selectors.clone();
    }
    vec![rule.at_rule.as_ref().map_or(String::new(), |at| {
        if at.prelude.is_empty() {
            format!("@{}", at.name)
        } else {
            format!("@{} {}", at.name, at.prelude)
        }
    })]
}

#[cfg(test)]
#[path = "_tests_/token_tracing/mod.rs"]
mod token_tracing_tests;
