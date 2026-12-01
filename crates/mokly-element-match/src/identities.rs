//! Identify values that occur exactly once in each owner region.

use std::collections::BTreeMap;

use crate::rows::{Row, Signature};

pub(super) struct Identities<K> {
    earlier: BTreeMap<K, Option<usize>>,
    later: BTreeMap<K, Option<usize>>,
}

impl<K: Ord> Identities<K> {
    pub(super) fn new<'a>(
        earlier: &[Row<'a>],
        later: &[Row<'a>],
        key: impl Fn(Signature<'a>) -> Option<K>,
    ) -> Self {
        let indices = |rows: &[Row<'a>]| {
            unique(
                rows.iter()
                    .filter_map(|row| key(row.signature).map(|key| (key, row.number))),
            )
        };
        Self {
            earlier: indices(earlier),
            later: indices(later),
        }
    }

    pub(super) fn pairs(&self) -> impl Iterator<Item = (usize, usize)> + '_ {
        self.earlier.iter().filter_map(|(key, &earlier)| {
            let later = self.later.get(key).copied().flatten();
            earlier.zip(later)
        })
    }

    pub(super) fn conflicts(&self, key: Option<K>, earlier: usize, later: usize) -> bool {
        key.and_then(|key| {
            let earlier = self.earlier.get(&key).copied().flatten();
            let later = self.later.get(&key).copied().flatten();
            earlier.zip(later)
        })
        .is_some_and(|pair| pair != (earlier, later))
    }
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
