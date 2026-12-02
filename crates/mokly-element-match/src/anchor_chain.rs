//! Find the runs shared by all highest-weight increasing chains.

use std::ops::Add;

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
pub(super) fn shared(runs: &[(usize, Weight)]) -> Vec<bool> {
    let mut later_positions: Vec<_> = runs.iter().map(|&(position, _)| position).collect();
    later_positions.sort_unstable();
    let ranks: Vec<_> = runs
        .iter()
        .map(|&(position, _)| later_positions.partition_point(|&other| other < position))
        .collect();

    let mut best = PrefixMax::new(runs.len());
    let before: Vec<_> = runs
        .iter()
        .zip(&ranks)
        .map(|(&(_, weight), &rank)| {
            let before = best.prefix(rank);
            best.record(rank, before + weight);
            before
        })
        .collect();
    let best_weight = best.prefix(runs.len());
    best.nodes.fill(Weight::default());

    let mut spans = Vec::new();
    for (index, (&(_, weight), &rank)) in runs.iter().zip(&ranks).enumerate().rev() {
        let reverse_rank = runs.len() - 1 - rank;
        let after = best.prefix(reverse_rank);
        best.record(reverse_rank, weight + after);
        let through = before[index] + weight;
        if through + after == best_weight {
            spans.push((before[index], through, index));
        }
    }
    spans.sort_unstable();

    let mut shared = vec![false; runs.len()];
    let mut furthest_end = Weight::default();
    let mut spans = spans.into_iter().peekable();
    while let Some((start, end, index)) = spans.next() {
        shared[index] = start >= furthest_end
            && spans
                .peek()
                .is_none_or(|&(next_start, _, _)| end <= next_start);
        furthest_end = furthest_end.max(end);
    }
    shared
}

/// Fenwick tree of maximum weights, with ranks numbered from zero.
struct PrefixMax {
    nodes: Vec<Weight>,
}

impl PrefixMax {
    fn new(len: usize) -> Self {
        Self {
            nodes: vec![Weight::default(); len + 1],
        }
    }

    /// The maximum for ranks strictly before `end`.
    fn prefix(&self, mut end: usize) -> Weight {
        let mut best = Weight::default();
        while end > 0 {
            best = best.max(self.nodes[end]);
            end &= end - 1;
        }
        best
    }

    fn record(&mut self, rank: usize, weight: Weight) {
        let mut index = rank + 1;
        while let Some(node) = self.nodes.get_mut(index) {
            *node = weight.max(*node);
            index += index.isolate_lowest_one();
        }
    }
}
