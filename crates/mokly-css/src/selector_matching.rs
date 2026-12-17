//! Shared selector preparation and element traversal for changes and their readers.

use std::ops::ControlFlow;

use cssparser_next::Parser;
use mokly_model::review_affected::ReviewSide;
use selectors::context::{
    MatchingForInvalidation, MatchingMode, NeedsSelectorFlags, QuirksMode, SelectorCaches,
};
use selectors::matching::{MatchingContext, matches_selector_list};
use selectors::parser::{ParseRelative, SelectorList};

use crate::match_tree::MatchTree;
use crate::rule_matching::{ElementMatch, MAX_HAS_TREE_DEPTH};
use crate::rules::{ConditionKind, Rule};
use crate::selector_element::Cursor;
use crate::selector_impl::{Implementation, SelectorParser};
use crate::selector_nesting::combine;
use crate::selector_scope::{broaden_nested, parent_has_anchor};

pub(crate) struct SelectorMatcher<'a> {
    trees: [Option<&'a MatchTree>; 2],
    invalid_tree: bool,
    deep_tree: bool,
}

impl<'a> SelectorMatcher<'a> {
    pub(crate) fn new(trees: [Option<&'a MatchTree>; 2]) -> Self {
        let invalid_tree = trees.iter().flatten().any(|tree| !tree.valid());
        let deep_tree = !invalid_tree
            && trees
                .iter()
                .flatten()
                .any(|tree| tree.exceeds_depth(MAX_HAS_TREE_DEPTH));
        Self {
            trees,
            invalid_tree,
            deep_tree,
        }
    }

    pub(crate) fn resolve(
        &self,
        rule: &Rule,
        original: &str,
        allow_global: bool,
    ) -> Option<String> {
        if self.invalid_tree || rule.selectors.is_empty() {
            return None;
        }
        let (combined, parent_anchor) = nesting(rule, original)?;
        let scope = broaden_nested(&combined, parent_anchor);
        if scope.unresolved
            || (!allow_global && scope.global)
            || (self.deep_tree && scope.relational)
        {
            return None;
        }
        Some(scope.text)
    }

    /// Visit matching elements. Ignored elements shape the match but supply no proof.
    pub(crate) fn visit(
        &self,
        selector: &str,
        mut visit: impl FnMut(ElementMatch) -> ControlFlow<()>,
    ) -> Option<()> {
        let selectors = SelectorList::<Implementation>::parse(
            &SelectorParser,
            &mut Parser::new(selector),
            ParseRelative::No,
        )
        .ok()?;
        for (side, tree) in [ReviewSide::Before, ReviewSide::After]
            .into_iter()
            .zip(self.trees)
        {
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
            for (element, node) in tree.elements.iter().enumerate() {
                if !node.ignored
                    && matches_selector_list(
                        &selectors,
                        &Cursor {
                            tree,
                            index: element,
                        },
                        &mut context,
                    )
                    && visit(ElementMatch { side, element }).is_break()
                {
                    return Some(());
                }
            }
        }
        Some(())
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
