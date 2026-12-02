//! Apply each matching step in order and record one result per earlier row.

use mokly_model::element_map::ElementMapV1;

use crate::anchors;
use crate::identities::{Reservations, pairs_by};
use crate::regions::{self, RegionPair};
use crate::rows::Signature;
use crate::scoring;

/// The result for one earlier element.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ElementMatch {
    /// An equal row in an anchored run.
    Present {
        /// Later element number.
        element: usize,
    },
    /// One changed row between two anchors.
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

/// Align two maps of one view, with results in earlier element-number order.
pub fn align(earlier: &ElementMapV1, later: &ElementMapV1) -> Vec<ElementMatch> {
    align_with_score_count(earlier, later).0
}

/// Align and report how many candidate scores the final stage evaluates.
pub(super) fn align_with_score_count(
    earlier: &ElementMapV1,
    later: &ElementMapV1,
) -> (Vec<ElementMatch>, usize) {
    let pairs = regions::pairs(earlier, later);
    let mut alignment = Alignment {
        results: vec![ElementMatch::Missing; earlier.rows.len()],
        used: vec![false; later.rows.len()],
    };
    for pair in &pairs {
        alignment.record_certain(pair);
    }
    let mut score_count = 0;
    for pair in &pairs {
        let (guesses, evaluated) = scoring::guesses(pair, &alignment.results, &alignment.used);
        score_count += evaluated;
        for guess in guesses {
            alignment.record(
                guess.earlier,
                ElementMatch::Matched {
                    element: guess.later,
                    score: guess.score,
                },
            );
        }
    }
    (alignment.results, score_count)
}

struct Alignment {
    results: Vec<ElementMatch>,
    used: Vec<bool>,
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

    fn record_certain(&mut self, pair: &RegionPair<'_>) {
        for row in &pair.earlier {
            if let Some(result) = self.results.get_mut(row.number) {
                *result = ElementMatch::Changed;
            }
        }
        let anchors = anchors::find(&pair.earlier, &pair.later);
        for &(earlier, later) in &anchors {
            if let Some((earlier, later)) = pair.earlier.get(earlier).zip(pair.later.get(later)) {
                self.record(
                    earlier.number,
                    ElementMatch::Present {
                        element: later.number,
                    },
                );
            }
        }
        let reserved = Reservations::new(pair, |earlier, later| {
            self.results.get(earlier) == Some(&ElementMatch::Changed)
                && self.used.get(later) == Some(&false)
        });
        self.record_changed_between_anchors(pair, &anchors, &reserved);
        for (earlier, later) in reserved.pairs() {
            self.record(earlier, ElementMatch::Moved { element: later });
        }
        for (earlier, later) in pairs_by(pair, Signature::textless_tag) {
            if earlier.signature == later.signature {
                self.record(
                    earlier.number,
                    ElementMatch::Moved {
                        element: later.number,
                    },
                );
            }
        }
    }

    fn record_changed_between_anchors(
        &mut self,
        pair: &RegionPair<'_>,
        anchors: &[(usize, usize)],
        reserved: &Reservations,
    ) {
        for bounds in anchors.windows(2) {
            if let &[(old_before, new_before), (old_after, new_after)] = bounds
                && old_after.checked_sub(old_before) == Some(2)
                && new_after.checked_sub(new_before) == Some(2)
                && let Some(earlier) = pair.earlier.get(old_before + 1)
                && let Some(later) = pair.later.get(new_before + 1)
                && earlier.signature != later.signature
                && !reserved.conflicts(earlier.number, later.number)
            {
                self.record(
                    earlier.number,
                    ElementMatch::PresentChanged {
                        element: later.number,
                    },
                );
            }
        }
    }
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
