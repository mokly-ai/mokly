//! Changed rule matching and proof from each applicable token's readers.

use std::collections::BTreeSet;
use std::ops::ControlFlow;

use mokly_model::review_affected::ReviewSide;

use crate::document_readers::DocumentReaders;
use crate::match_tree::MatchTree;
use crate::rules::{Rule, RuleChange, RuleDiff, RuleFailure};
use crate::selector_evidence::{SelectorEvidence, SelectorOutcome, SelectorSet};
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
pub type SelectorMatch = SelectorEvidence<ElementMatch>;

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
                        let mut records = SelectorSet::default();
                        add_selectors(
                            &mut records,
                            change.before.iter().chain(&change.after),
                            &matcher,
                            Mode::Change {
                                references: change.references_changed(),
                                custom: change.custom_changed(),
                            },
                        );
                        records.into_vec()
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
    let mut definitions = SelectorSet::default();
    add_selectors(
        &mut definitions,
        change.before.iter().chain(&change.after),
        matcher,
        Mode::Definition,
    );
    let definitions = definitions.into_vec();
    let applicable = definitions
        .iter()
        .any(|selector| !selector.matches().is_empty());
    if !applicable {
        return definitions
            .into_iter()
            .filter(SelectorMatch::is_unresolved)
            .collect();
    }
    let Some(trace) = readers.trace(names) else {
        let mut unresolved = SelectorSet::default();
        for mut selector in definitions.into_iter().filter(kept) {
            selector.outcome = SelectorOutcome::Unresolved;
            unresolved.insert(selector);
        }
        return unresolved.into_vec();
    };
    let mut records = SelectorSet::default();
    for selector in definitions.into_iter().filter(SelectorMatch::is_unresolved) {
        records.insert(selector);
    }
    add_selectors(&mut records, trace.rules.into_iter(), matcher, Mode::Reader);
    if !trace.attributes.is_empty() {
        records.insert(SelectorMatch {
            selector: "[style]".into(),
            outcome: SelectorOutcome::Matched(trace.attributes),
        });
    }
    records.into_vec()
}

fn kept(selector: &SelectorMatch) -> bool {
    selector.is_unresolved() || !selector.matches().is_empty()
}

#[derive(Clone, Copy)]
enum Mode {
    Change { references: bool, custom: bool },
    Definition,
    Reader,
}

fn add_selectors<'a>(
    records: &mut SelectorSet<ElementMatch>,
    rules: impl Iterator<Item = &'a Rule>,
    matcher: &SelectorMatcher<'_>,
    mode: Mode,
) {
    let mut seen = BTreeSet::new();
    let references = matches!(
        mode,
        Mode::Change {
            references: true,
            ..
        }
    );
    for rule in rules {
        for selector in selector_text(rule) {
            let outcome = if !references
                && let Some(text) =
                    matcher.resolve(rule, &selector, matches!(mode, Mode::Definition))
            {
                if !seen.insert((selector.clone(), text.clone())) {
                    continue;
                }
                match_selector(matcher, &text, mode)
            } else {
                SelectorOutcome::Unresolved
            };
            records.insert(SelectorMatch { selector, outcome });
        }
    }
}

fn match_selector(
    matcher: &SelectorMatcher<'_>,
    text: &str,
    mode: Mode,
) -> SelectorOutcome<ElementMatch> {
    let custom = matches!(mode, Mode::Change { custom: true, .. });
    let first_only = custom || matches!(mode, Mode::Definition);
    let mut matches = Vec::new();
    let outcome = matcher.visit(text, |element| {
        matches.push(element);
        if first_only {
            ControlFlow::Break(())
        } else {
            ControlFlow::Continue(())
        }
    });
    if outcome.is_none() || (custom && !matches.is_empty()) {
        SelectorOutcome::Unresolved
    } else {
        SelectorOutcome::Matched(matches)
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
