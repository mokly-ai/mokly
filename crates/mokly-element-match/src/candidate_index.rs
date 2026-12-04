//! Index available later rows by the facts they could share with an earlier row.

use std::iter;

use mokly_model::element_map_memory::BudgetVec;

use crate::rows::Row;
use crate::strings::StringId;
use crate::work::{AlignError, Work};

const ID_BIT: usize = 1;
const TEXT_BIT: usize = 2;
const CLASS_BIT: usize = 4;
const PARENT_BIT: usize = 8;
pub(super) const SUBSET_COUNT: usize = 16;

#[derive(Clone, Copy, Eq, Ord, PartialEq, PartialOrd)]
pub(super) struct Facts {
    pub(super) id: Option<StringId>,
    pub(super) text: Option<u32>,
    pub(super) class: Option<StringId>,
    pub(super) parent: Option<usize>,
}

impl Facts {
    pub(super) fn new(row: &Row, parent: Option<usize>) -> Self {
        Self {
            id: row.signature.id(),
            text: row.signature.text(),
            class: row.signature.class(),
            parent,
        }
    }

    pub(super) fn subsets(self) -> impl Iterator<Item = usize> {
        let mask = usize::from(self.id.is_some())
            | (usize::from(self.text.is_some()) * TEXT_BIT)
            | (usize::from(self.class.is_some()) * CLASS_BIT)
            | (usize::from(self.parent.is_some()) * PARENT_BIT);
        iter::successors(Some(mask), move |subset| {
            subset.checked_sub(1).map(|previous| previous & mask)
        })
    }

    pub(super) fn select(self, subset: usize) -> Self {
        Self {
            id: self.id.filter(|_| subset & ID_BIT != 0),
            text: self.text.filter(|_| subset & TEXT_BIT != 0),
            class: self.class.filter(|_| subset & CLASS_BIT != 0),
            parent: self.parent.filter(|_| subset & PARENT_BIT != 0),
        }
    }
}

type CandidateKey = ((StringId, u8), Facts);

fn key(row: &Row, subset: usize) -> CandidateKey {
    (
        row.signature.tag_and_namespace(),
        Facts::new(row, row.parent).select(subset),
    )
}

/// Each fact subset has one sorted array of row positions, grouped by tag,
/// namespace, and the values of the selected facts.
pub(super) struct CandidateIndex<'rows> {
    pub(super) rows: &'rows [Row],
    by_subset: [BudgetVec<usize, 8>; SUBSET_COUNT],
}

impl<'rows> CandidateIndex<'rows> {
    pub(super) fn new(
        rows: &'rows [Row],
        used: &[bool],
        work: &mut Work,
    ) -> Result<Self, AlignError> {
        let mut by_subset: [BudgetVec<usize, 8>; SUBSET_COUNT] =
            std::array::from_fn(|_| BudgetVec::new(&work.memory));
        work.charge(rows.len())?;
        for (position, row) in rows.iter().enumerate() {
            if !used[row.number] {
                for subset in Facts::new(row, row.parent).subsets() {
                    work.charge(1)?;
                    by_subset[subset].push(position)?;
                }
            }
        }
        for (subset, positions) in by_subset.iter_mut().enumerate() {
            let key_at = |position| key(&rows[position], subset);
            let sort_key = |&position: &usize| (key_at(position), position);
            work.charge(positions.len())?;
            if !positions.is_sorted_by_key(sort_key) {
                work.sort(positions.len())?;
                positions.sort_unstable_by_key(sort_key);
            }
            work.charge(positions.len())?;
            let mut last = None;
            let mut copies = 0;
            positions.retain(|&position| {
                let current = key_at(position);
                if last != Some(current) {
                    last = Some(current);
                    copies = 0;
                }
                copies += 1;
                copies <= 2
            });
        }
        Ok(Self { rows, by_subset })
    }

    /// A top-two row must appear among the first two rows for the subset of
    /// facts it actually shares. Any earlier rows in that group would have
    /// at least its score and would precede it in the original scan.
    pub(super) fn first_two(
        &self,
        subset: usize,
        wanted: CandidateKey,
        work: &mut Work,
    ) -> Result<[Option<usize>; 2], AlignError> {
        let positions = &self.by_subset[subset];
        let key_at = |position| key(&self.rows[position], subset);
        work.lookup(positions.len())?;
        let start = positions.partition_point(|&position| key_at(position) < wanted);
        work.charge((positions.len() - start).min(2))?;
        Ok([start, start + 1].map(|index| {
            positions
                .get(index)
                .copied()
                .filter(|&position| key_at(position) == wanted)
        }))
    }
}
