//! Identify values that occur exactly once in each owner region.

use std::collections::BTreeMap;

use crate::regions::RegionPair;
use crate::rows::{Row, Signature};

/// Available pairs by unique identity, with one reservation per endpoint.
#[derive(Default)]
pub(super) struct Reservations {
    earlier: BTreeMap<usize, usize>,
    later: BTreeMap<usize, usize>,
}

impl Reservations {
    /// Check uniqueness across the whole region and give available ID pairs priority.
    pub(super) fn new(pair: &RegionPair<'_>, available: impl Fn(usize, usize) -> bool) -> Self {
        let mut reserved = Self::default();
        for (earlier, later) in
            pairs_by(pair, Signature::id).chain(pairs_by(pair, Signature::text_identity))
        {
            let (earlier, later) = (earlier.number, later.number);
            if available(earlier, later)
                && !reserved.earlier.contains_key(&earlier)
                && !reserved.later.contains_key(&later)
            {
                reserved.earlier.insert(earlier, later);
                reserved.later.insert(later, earlier);
            }
        }
        reserved
    }

    pub(super) fn pairs(self) -> impl Iterator<Item = (usize, usize)> {
        self.earlier.into_iter()
    }

    pub(super) fn conflicts(&self, earlier: usize, later: usize) -> bool {
        self.earlier
            .get(&earlier)
            .is_some_and(|&reserved| reserved != later)
            || self
                .later
                .get(&later)
                .is_some_and(|&reserved| reserved != earlier)
    }
}

/// Find each pair whose key occurs once on both sides of a region.
pub(super) fn pairs_by<'rows, 'map, K: Ord>(
    pair: &'rows RegionPair<'map>,
    key: impl Fn(Signature<'map>) -> Option<K>,
) -> impl Iterator<Item = (&'rows Row<'map>, &'rows Row<'map>)> {
    let indices = |rows: &'rows [Row<'map>]| {
        unique(
            rows.iter()
                .filter_map(|row| key(row.signature).map(|key| (key, row))),
        )
    };
    let later = indices(&pair.later);
    indices(&pair.earlier)
        .into_iter()
        .filter_map(move |(key, earlier)| earlier.zip(later.get(&key).copied().flatten()))
}

/// Retain a key with no value after its second occurrence.
pub(super) fn unique<K: Ord, V>(items: impl IntoIterator<Item = (K, V)>) -> BTreeMap<K, Option<V>> {
    let mut result = BTreeMap::new();
    for (key, value) in items {
        result
            .entry(key)
            .and_modify(|item| *item = None)
            .or_insert(Some(value));
    }
    result
}
