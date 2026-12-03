//! Pure per-rule matching against both composed documents with retained element proof.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::ControlFlow;

use cssparser_next::Parser;
use mokly_model::review_affected::ReviewSide;
use selectors::context::{
    MatchingForInvalidation, MatchingMode, NeedsSelectorFlags, QuirksMode, SelectorCaches,
};
use selectors::matching::{MatchingContext, matches_selector_list};
use selectors::parser::{ParseRelative, SelectorList};

use crate::match_tree::MatchTree;
use crate::rules::{ConditionKind, Rule, RuleChange, RuleDiff, RuleFailure};
use crate::selector_element::Cursor;
use crate::selector_impl::{Implementation, SelectorParser};
use crate::selector_nesting::combine;
use crate::selector_scope::{broaden_nested, parent_has_anchor};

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
    /// Original selector, before nesting substitution or state broadening.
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
    /// Original selector records in first occurrence order.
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

/// Match every selector of every diffed rule against both supplied documents.
/// Kept constructs are checked before ordinary matching: a failed nesting substitution,
/// an invalid tree, a changed reference, a selector-less rule, a construct that
/// broadening keeps, a relational selector over a too-deep tree, and a parse failure.
/// Each check only marks the selector unresolved, so their order is not observable.
/// A changed custom declaration is kept after matching, only where the selector matches,
/// because it reaches only the matched elements and their descendants. Its scan stops at
/// the first match, and each selector of a change is matched once.
pub fn match_document(
    diff: &RuleDiff,
    before: Option<&MatchTree>,
    after: Option<&MatchTree>,
) -> DocumentMatching {
    let RuleDiff::Resolved {
        added,
        removed,
        changed,
    } = diff
    else {
        let RuleDiff::Unresolved(failures) = diff else {
            return DocumentMatching::Resolved(Vec::new());
        };
        return DocumentMatching::Unresolved(failures.clone());
    };
    let invalid_tree =
        before.is_some_and(|tree| !tree.valid()) || after.is_some_and(|tree| !tree.valid());
    let deep_tree = !invalid_tree
        && before
            .into_iter()
            .chain(after)
            .any(|tree| tree.exceeds_depth(MAX_HAS_TREE_DEPTH));
    DocumentMatching::Resolved(
        added
            .iter()
            .chain(removed)
            .chain(changed)
            .map(|change| {
                let mut records: BTreeMap<String, SelectorMatch> = BTreeMap::new();
                let mut order = Vec::new();
                let mut seen_by_selector: BTreeMap<String, BTreeSet<(ReviewSide, usize)>> =
                    BTreeMap::new();
                let mut operations = 0;
                let mut matched = BTreeSet::new();
                for rule in change.before.iter().chain(&change.after) {
                    let selectors = if rule.selectors.is_empty() {
                        vec![rule.at_rule.as_ref().map_or(String::new(), |at| {
                            format!(
                                "@{}{}{}",
                                at.name,
                                if at.prelude.is_empty() { "" } else { " " },
                                at.prelude
                            )
                        })]
                    } else {
                        rule.selectors.clone()
                    };
                    for original in selectors {
                        if !records.contains_key(&original) {
                            order.push(original.clone());
                        }
                        let record =
                            records
                                .entry(original.clone())
                                .or_insert_with(|| SelectorMatch {
                                    selector: original.clone(),
                                    unresolved: false,
                                    elements: Vec::new(),
                                });
                        let seen = seen_by_selector.entry(original.clone()).or_default();
                        let Some((combined, parent_anchor)) = nesting(rule, &original) else {
                            record.unresolved = true;
                            continue;
                        };
                        let scope = broaden_nested(&combined, parent_anchor);
                        if invalid_tree
                            || change.references_changed()
                            || rule.selectors.is_empty()
                            || scope.unresolved
                            || (deep_tree && scope.relational)
                        {
                            record.unresolved = true;
                            continue;
                        }
                        if !matched.insert((original.clone(), scope.text.clone())) {
                            continue;
                        }
                        let Ok(selectors) = SelectorList::parse(
                            &SelectorParser,
                            &mut Parser::new(&scope.text),
                            ParseRelative::No,
                        ) else {
                            record.unresolved = true;
                            continue;
                        };
                        let trees = [(ReviewSide::Before, before), (ReviewSide::After, after)];
                        if change.custom_changed() {
                            each_match(&selectors, trees, |_, _| {
                                record.unresolved = true;
                                ControlFlow::Break(())
                            });
                            continue;
                        }
                        each_match(&selectors, trees, |side, element| {
                            push_unique(
                                &mut record.elements,
                                &mut *seen,
                                side,
                                element,
                                &mut operations,
                            );
                            ControlFlow::Continue(())
                        });
                    }
                }
                MatchedRule {
                    change: change.clone(),
                    selectors: order
                        .into_iter()
                        .filter_map(|selector| records.remove(&selector))
                        .collect(),
                }
            })
            .collect(),
    )
}

/// Visit each element that the selectors match on each available side, until `visit` breaks.
fn each_match(
    selectors: &SelectorList<Implementation>,
    trees: [(ReviewSide, Option<&MatchTree>); 2],
    mut visit: impl FnMut(ReviewSide, usize) -> ControlFlow<()>,
) {
    for (side, tree) in trees {
        let Some(tree) = tree else {
            continue;
        };
        let mut caches = SelectorCaches::default();
        let mut context = MatchingContext::new(
            MatchingMode::Normal,
            None,
            &mut caches,
            QuirksMode::NoQuirks,
            NeedsSelectorFlags::No,
            MatchingForInvalidation::No,
        );
        for element in 0..tree.elements.len() {
            let cursor = Cursor {
                tree,
                index: element,
            };
            if matches_selector_list(selectors, &cursor, &mut context)
                && visit(side, element).is_break()
            {
                return;
            }
        }
    }
}

fn push_unique(
    elements: &mut Vec<ElementMatch>,
    seen: &mut BTreeSet<(ReviewSide, usize)>,
    side: ReviewSide,
    element: usize,
    operations: &mut usize,
) {
    *operations += 1;
    if seen.insert((side, element)) {
        elements.push(ElementMatch { side, element });
    }
}

fn nesting(rule: &Rule, selector: &str) -> Option<(String, bool)> {
    let mut parent = None;
    for condition in &rule.conditions {
        if condition.kind == ConditionKind::NestingParent {
            parent = Some(combine(&condition.prelude, parent.as_deref())?);
        }
    }
    let parent_anchor = parent.as_deref().is_some_and(parent_has_anchor);
    Some((combine(selector, parent.as_deref())?, parent_anchor))
}

#[cfg(test)]
#[path = "_tests_/rule_matching_tests.rs"]
mod rule_matching_tests;
