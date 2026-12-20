//! Selector evidence preserves match sets and unresolved outcomes through attribution.

use std::collections::BTreeMap;
use std::collections::btree_map::Entry;

/// One authored selector with the outcome of one or more equal occurrences.
#[derive(Clone, Debug)]
pub struct SelectorEvidence<T> {
    /// Authored selector text, or `[style]` for an attribute reader.
    pub selector: String,
    /// The result of testing this selector in its own context.
    pub outcome: SelectorOutcome<T>,
}

/// A resolved selector can provide matches. An unresolved selector keeps the rule with no proof.
#[derive(Clone, Debug)]
pub enum SelectorOutcome<T> {
    /// All matches from resolved contexts, empty when none matched.
    Matched(Vec<T>),
    /// A conservative construct prevented proof.
    Unresolved,
}

impl<T> SelectorEvidence<T> {
    /// Whether a conservative construct prevented proof.
    pub fn is_unresolved(&self) -> bool {
        matches!(self.outcome, SelectorOutcome::Unresolved)
    }

    /// Proven matches across the available document sides.
    pub fn matches(&self) -> &[T] {
        match &self.outcome {
            SelectorOutcome::Matched(matches) => matches,
            SelectorOutcome::Unresolved => &[],
        }
    }
}

/// Union equal outcomes without losing proof for a different owner.
pub(crate) struct SelectorSet<T> {
    ordered: Vec<SelectorEvidence<T>>,
    indices: BTreeMap<(String, bool), usize>,
}

impl<T> Default for SelectorSet<T> {
    fn default() -> Self {
        Self {
            ordered: Vec::new(),
            indices: BTreeMap::new(),
        }
    }
}

impl<T> SelectorSet<T> {
    pub(crate) fn insert(&mut self, evidence: SelectorEvidence<T>) {
        let key = (evidence.selector.clone(), evidence.is_unresolved());
        match self.indices.entry(key) {
            Entry::Vacant(entry) => {
                entry.insert(self.ordered.len());
                self.ordered.push(evidence);
            }
            Entry::Occupied(entry) => {
                if let SelectorOutcome::Matched(matches) = evidence.outcome
                    && let SelectorOutcome::Matched(previous) =
                        &mut self.ordered[*entry.get()].outcome
                {
                    previous.extend(matches);
                }
            }
        }
    }

    pub(crate) fn into_vec(self) -> Vec<SelectorEvidence<T>> {
        self.ordered
    }
}
