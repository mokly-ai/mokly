//! Apply each matching step in order and record one result per earlier row.

use mokly_model::element_map::{CheckedElementMap, LookupBudget};
use mokly_model::element_map_memory::BudgetVec;

use crate::anchors;
use crate::identities::{IdentityPairs, Reservations};
use crate::regions::{self, RegionPair};
use crate::rows::Row;
use crate::scoring;
use crate::work::{AlignError, Work};

/// The result for one earlier element.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ElementMatch {
    /// An equal row in an anchored run.
    Present {
        /// Later element number.
        element: usize,
    },
    /// One changed row between two anchors with evidence of continuity.
    PresentChanged {
        /// Later element number.
        element: usize,
    },
    /// A pair with a unique identity or an unchanged, unique textless signature.
    Moved {
        /// Later element number.
        element: usize,
    },
    /// A guess that meets the score and lead thresholds.
    Matched {
        /// Later element number.
        element: usize,
        /// Integer score from 0 to 100.
        score: u8,
    },
    /// The owner paired, but the element has no later match.
    Changed,
    /// The owner region has no later pair.
    Missing,
}

/// Align two checked maps of one view in earlier element-number order.
///
/// The lookup charges for the result while `align` builds it. The reservation
/// ends when `align` returns. The caller then owns that memory outside the budget.
///
/// # Errors
///
/// Returns [`AlignError::TooLarge`] when the call exceeds either budget, or
/// [`AlignError::BudgetMismatch`] when a map was read on another budget.
pub fn align(
    earlier: &CheckedElementMap,
    later: &CheckedElementMap,
    budget: LookupBudget,
) -> Result<Vec<ElementMatch>, AlignError> {
    if !earlier.is_charged_to(&budget) || !later.is_charged_to(&budget) {
        return Err(AlignError::BudgetMismatch);
    }
    align_with_budget(earlier, later, &mut Work::new(budget))
}

pub(super) fn align_with_budget(
    earlier: &CheckedElementMap,
    later: &CheckedElementMap,
    work: &mut Work,
) -> Result<Vec<ElementMatch>, AlignError> {
    let (earlier, later) = (earlier.as_map(), later.as_map());
    let pairs = regions::pairs(earlier, later, work)?;
    work.charge(earlier.rows.len() + later.rows.len())?;
    let mut alignment = Alignment {
        results: BudgetVec::from_fn(&work.memory, earlier.rows.len(), || ElementMatch::Missing)?,
        used: BudgetVec::from_fn(&work.memory, later.rows.len(), || false)?,
    };
    for pair in &pairs {
        work.charge(1)?;
        alignment.record_certain(pair, work)?;
    }
    for pair in &pairs {
        work.charge(1)?;
        for guess in scoring::guesses(pair, &alignment.results, &alignment.used, work)? {
            work.charge(1)?;
            alignment.record(
                guess.earlier,
                ElementMatch::Matched {
                    element: guess.later,
                    score: guess.score,
                },
            );
        }
    }
    // The lease drops here, so the result leaves the budget when `align` returns.
    let (results, _lease) = alignment.results.into_parts();
    Ok(results)
}

struct Alignment {
    results: BudgetVec<ElementMatch, 16>,
    used: BudgetVec<bool, 1>,
}

impl Alignment {
    fn record(&mut self, earlier: usize, result: ElementMatch) {
        if let Some(later) = result.later_element()
            && let Some(slot @ ElementMatch::Changed) = self.results.get_mut(earlier)
            && let Some(used @ false) = self.used.get_mut(later)
        {
            *slot = result;
            *used = true;
        }
    }

    fn record_certain(&mut self, pair: &RegionPair, work: &mut Work) -> Result<(), AlignError> {
        work.charge(pair.earlier.len())?;
        for row in &pair.earlier {
            self.results[row.number] = ElementMatch::Changed;
        }
        let mut identities = None;
        let anchors = anchors::find(pair, &mut identities, work)?;
        work.charge(anchors.len())?;
        for &(earlier, later) in &anchors {
            self.record(
                pair.earlier[earlier].number,
                ElementMatch::Present {
                    element: pair.later[later].number,
                },
            );
        }
        if anchors.len() == pair.earlier.len() || anchors.len() == pair.later.len() {
            return Ok(());
        }
        let identities = IdentityPairs::get_or_build(&mut identities, pair, work)?;
        let available = |earlier: usize, later: usize| {
            self.results[earlier] == ElementMatch::Changed && !self.used[later]
        };
        let reserved = Reservations::new(identities, available, work)?;
        self.record_changed_between_anchors(pair, &anchors, &reserved, work)?;
        for (earlier, later) in reserved.pairs() {
            work.charge(1)?;
            self.record(earlier, ElementMatch::Moved { element: later });
        }
        Ok(())
    }

    fn record_changed_between_anchors(
        &mut self,
        pair: &RegionPair,
        anchors: &[(usize, usize)],
        reserved: &Reservations,
        work: &mut Work,
    ) -> Result<(), AlignError> {
        work.charge(anchors.len().saturating_sub(1))?;
        for &[(old_before, new_before), (old_after, new_after)] in anchors.array_windows() {
            if old_after.checked_sub(old_before) != Some(2)
                || new_after.checked_sub(new_before) != Some(2)
            {
                continue;
            }
            let earlier = &pair.earlier[old_before + 1];
            let later = &pair.later[new_before + 1];
            let next = (&pair.earlier[old_after], &pair.later[new_after]);
            if earlier.signature != later.signature
                && !reserved.conflicts(earlier.number, later.number, work)?
                && has_positional_evidence(earlier, later, next, reserved, work)?
            {
                self.record(
                    earlier.number,
                    ElementMatch::PresentChanged {
                        element: later.number,
                    },
                );
            }
        }
        Ok(())
    }
}

/// A reservation across different tags can only come from a unique ID.
fn has_positional_evidence(
    earlier: &Row,
    later: &Row,
    (earlier_next, later_next): (&Row, &Row),
    reserved: &Reservations,
    work: &mut Work,
) -> Result<bool, AlignError> {
    let (earlier_tag, earlier_namespace) = earlier.signature.tag_and_namespace();
    let (later_tag, later_namespace) = later.signature.tag_and_namespace();
    Ok(earlier_namespace == later_namespace
        && (earlier_tag == later_tag
            || reserved.contains(earlier.number, later.number, work)?
            || earlier
                .signature
                .text()
                .is_some_and(|digest| later.signature.text() == Some(digest))
            || (earlier_next.parent == Some(earlier.number)
                && later_next.parent == Some(later.number))))
}

impl ElementMatch {
    fn later_element(self) -> Option<usize> {
        match self {
            Self::Present { element }
            | Self::PresentChanged { element }
            | Self::Moved { element }
            | Self::Matched { element, .. } => Some(element),
            Self::Changed | Self::Missing => None,
        }
    }

    pub(super) fn certain_element(self) -> Option<usize> {
        match self {
            Self::Matched { .. } => None,
            result => result.later_element(),
        }
    }
}
