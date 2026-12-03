//! Identify values that occur exactly once in each owner region.

use std::collections::BTreeMap;

use crate::regions::RegionPair;
use crate::rows::{Row, Signature};
use crate::work::{AlignError, Work};

/// Candidate identity pairs, counted over the whole region on each side.
pub(super) struct IdentityPairs {
    ids: BTreeMap<usize, usize>,
    text: BTreeMap<usize, usize>,
    textless: BTreeMap<usize, usize>,
}

impl IdentityPairs {
    pub(super) fn get_or_build<'pairs>(
        stored: &'pairs mut Option<Self>,
        pair: &RegionPair,
        work: &mut Work,
    ) -> Result<&'pairs Self, AlignError> {
        match stored {
            Some(pairs) => Ok(pairs),
            None => Ok(stored.insert(Self::new(pair, work)?)),
        }
    }

    fn new(pair: &RegionPair, work: &mut Work) -> Result<Self, AlignError> {
        Ok(Self {
            ids: pairs_by(pair, Signature::id, |_, _| true, work)?,
            text: pairs_by(pair, Signature::text_identity, |_, _| true, work)?,
            textless: pairs_by(
                pair,
                Signature::textless_tag,
                |earlier, later| earlier == later,
                work,
            )?,
        })
    }

    pub(super) fn contains(
        &self,
        earlier: usize,
        later: usize,
        work: &mut Work,
    ) -> Result<bool, AlignError> {
        for pairs in self.in_priority_order() {
            work.lookup(pairs.len())?;
            if pairs.get(&earlier) == Some(&later) {
                return Ok(true);
            }
        }
        Ok(false)
    }

    fn in_priority_order(&self) -> [&BTreeMap<usize, usize>; 3] {
        [&self.ids, &self.text, &self.textless]
    }
}

/// Available pairs by unique identity, with one reservation per endpoint.
#[derive(Default)]
pub(super) struct Reservations {
    earlier: BTreeMap<usize, usize>,
    later: BTreeMap<usize, usize>,
}

impl Reservations {
    /// Reserve available ID pairs first, then text and textless pairs.
    pub(super) fn new(
        identities: &IdentityPairs,
        available: impl Fn(usize, usize) -> bool,
        work: &mut Work,
    ) -> Result<Self, AlignError> {
        let mut reserved = Self::default();
        for (&earlier, &later) in identities.in_priority_order().into_iter().flatten() {
            work.charge(1)?;
            if available(earlier, later)
                && !reserved.conflicts_at_either_end(earlier, later, work)?
            {
                work.lookup(reserved.earlier.len() + 1)?;
                work.lookup(reserved.later.len() + 1)?;
                reserved.earlier.insert(earlier, later);
                reserved.later.insert(later, earlier);
            }
        }
        Ok(reserved)
    }

    pub(super) fn pairs(self) -> impl Iterator<Item = (usize, usize)> {
        self.earlier.into_iter()
    }

    fn conflicts_at_either_end(
        &self,
        earlier: usize,
        later: usize,
        work: &mut Work,
    ) -> Result<bool, AlignError> {
        work.lookup(self.earlier.len())?;
        work.lookup(self.later.len())?;
        Ok(self.earlier.contains_key(&earlier) || self.later.contains_key(&later))
    }

    pub(super) fn contains(
        &self,
        earlier: usize,
        later: usize,
        work: &mut Work,
    ) -> Result<bool, AlignError> {
        work.lookup(self.earlier.len())?;
        Ok(self.earlier.get(&earlier) == Some(&later))
    }

    pub(super) fn conflicts(
        &self,
        earlier: usize,
        later: usize,
        work: &mut Work,
    ) -> Result<bool, AlignError> {
        work.lookup(self.earlier.len())?;
        work.lookup(self.later.len())?;
        Ok(self
            .earlier
            .get(&earlier)
            .is_some_and(|&reserved| reserved != later)
            || self
                .later
                .get(&later)
                .is_some_and(|&reserved| reserved != earlier))
    }
}

/// Find each pair whose key occurs once on both sides of a region.
fn pairs_by<'rows, K: Ord>(
    pair: &'rows RegionPair,
    key: impl Fn(Signature) -> Option<K>,
    agrees: impl Fn(Signature, Signature) -> bool,
    work: &mut Work,
) -> Result<BTreeMap<usize, usize>, AlignError> {
    let mut index = |rows: &'rows [Row]| {
        work.charge(rows.len())?;
        unique(
            rows.iter()
                .filter_map(|row| key(row.signature).map(|key| (key, row))),
            work,
        )
    };
    let earlier = index(&pair.earlier)?;
    let later = index(&pair.later)?;
    let mut pairs = BTreeMap::new();
    for (key, earlier) in earlier {
        work.charge(1)?;
        let Some(earlier) = earlier else {
            continue;
        };
        work.lookup(later.len())?;
        if let Some(&Some(later)) = later.get(&key)
            && agrees(earlier.signature, later.signature)
        {
            work.lookup(pairs.len() + 1)?;
            pairs.insert(earlier.number, later.number);
        }
    }
    Ok(pairs)
}

/// Retain a key with no value after its second occurrence.
pub(super) fn unique<K: Ord, V>(
    items: impl IntoIterator<Item = (K, V)>,
    work: &mut Work,
) -> Result<BTreeMap<K, Option<V>>, AlignError> {
    let mut result = BTreeMap::new();
    for (key, value) in items {
        work.lookup(result.len() + 1)?;
        result
            .entry(key)
            .and_modify(|item| *item = None)
            .or_insert(Some(value));
    }
    Ok(result)
}
