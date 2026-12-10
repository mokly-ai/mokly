//! Find the runs shared by all highest-weight increasing chains.

use std::ops::Add;

use mokly_model::element_map_memory::BudgetVec;

use crate::work::{AlignError, Work};

/// Preserve rows without identity first, then maximize the number of rows.
#[derive(Clone, Copy, Default, Eq, Ord, PartialEq, PartialOrd)]
pub(super) struct Weight {
    pub(super) without_identity: usize,
    pub(super) rows: usize,
}

impl Add for Weight {
    type Output = Self;

    fn add(self, other: Self) -> Self {
        Self {
            without_identity: self.without_identity + other.without_identity,
            rows: self.rows + other.rows,
        }
    }
}

/// The input lists weighted runs in earlier order, with their later positions.
/// Each run on a best chain occupies the span from its best prefix weight
/// to that weight plus its own. It is shared when no other run on a best
/// chain overlaps that span.
pub(super) fn shared(
    runs: &[(usize, Weight)],
    work: &mut Work,
) -> Result<BudgetVec<bool, 1>, AlignError> {
    work.charge(runs.len())?;
    let mut later_positions = BudgetVec::<_, 8>::with_capacity(&work.memory, runs.len())?;
    later_positions.extend(runs.iter().map(|&(position, _)| position))?;
    work.sort(later_positions.len())?;
    later_positions.sort_unstable();
    let mut ranks = BudgetVec::<_, 8>::with_capacity(&work.memory, runs.len())?;
    for &(position, _) in runs {
        work.lookup(later_positions.len())?;
        ranks.push(later_positions.partition_point(|&other| other < position))?;
    }

    work.charge(runs.len() + 1)?;
    let mut best = PrefixMax::new(runs.len(), work)?;
    let mut before = BudgetVec::<_, 16>::with_capacity(&work.memory, runs.len())?;
    for (&(_, weight), &rank) in runs.iter().zip(&ranks) {
        work.charge(1)?;
        let prefix = best.prefix(rank, work)?;
        best.record(rank, prefix + weight, work)?;
        before.push(prefix)?;
    }
    let best_weight = best.prefix(runs.len(), work)?;
    work.charge(best.nodes.len())?;
    best.nodes.fill(Weight::default());

    let mut spans = BudgetVec::<_, 40>::new(&work.memory);
    for (index, (&(_, weight), &rank)) in runs.iter().zip(&ranks).enumerate().rev() {
        work.charge(1)?;
        let reverse_rank = runs.len() - 1 - rank;
        let after = best.prefix(reverse_rank, work)?;
        best.record(reverse_rank, weight + after, work)?;
        let through = before[index] + weight;
        if through + after == best_weight {
            spans.push((before[index], through, index))?;
        }
    }
    work.sort(spans.len())?;
    spans.sort_unstable();

    work.charge(runs.len())?;
    let mut shared = BudgetVec::from_fn(&work.memory, runs.len(), || false)?;
    let mut furthest_end = Weight::default();
    let mut spans = spans.into_iter().peekable();
    while let Some((start, end, index)) = spans.next() {
        work.charge(1)?;
        shared[index] = start >= furthest_end
            && spans
                .peek()
                .is_none_or(|&(next_start, _, _)| end <= next_start);
        furthest_end = furthest_end.max(end);
    }
    Ok(shared)
}

/// Fenwick tree of maximum weights, with ranks numbered from zero.
struct PrefixMax {
    nodes: BudgetVec<Weight, 16>,
}

impl PrefixMax {
    fn new(len: usize, work: &Work) -> Result<Self, AlignError> {
        Ok(Self {
            nodes: BudgetVec::from_fn(&work.memory, len + 1, Weight::default)?,
        })
    }

    /// The maximum for ranks strictly before `end`.
    fn prefix(&self, mut end: usize, work: &mut Work) -> Result<Weight, AlignError> {
        let mut best = Weight::default();
        while end > 0 {
            work.charge(1)?;
            best = best.max(self.nodes[end]);
            end &= end - 1;
        }
        Ok(best)
    }

    fn record(&mut self, rank: usize, weight: Weight, work: &mut Work) -> Result<(), AlignError> {
        let mut index = rank + 1;
        while let Some(node) = self.nodes.get_mut(index) {
            work.charge(1)?;
            *node = weight.max(*node);
            index += index.isolate_lowest_one();
        }
        Ok(())
    }
}
