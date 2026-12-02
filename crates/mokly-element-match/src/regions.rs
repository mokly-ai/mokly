//! Pair owner regions before comparing their rows.

use std::mem;

use mokly_model::element_map::{ElementMapV1, ElementRegion, ElementRegionKind};

use crate::identities::unique;
use crate::rows::Row;

pub(super) struct RegionPair<'a> {
    pub(super) earlier: Vec<Row<'a>>,
    pub(super) later: Vec<Row<'a>>,
}

pub(super) fn pairs<'a>(earlier: &'a ElementMapV1, later: &'a ElementMapV1) -> Vec<RegionPair<'a>> {
    let mut old = group_rows(earlier);
    let mut new = group_rows(later);
    let earlier_keys = unique(earlier.regions.iter().map(key).zip(0..));
    let later_keys = unique(later.regions.iter().map(key).zip(0..));
    let mut pairs = vec![RegionPair {
        earlier: old.entry,
        later: new.entry,
    }];
    for (key, earlier_index) in earlier_keys {
        if let Some(earlier_index) = earlier_index
            && let Some(&Some(later_index)) = later_keys.get(&key)
            && let Some(earlier) = old.owned.get_mut(earlier_index)
            && let Some(later) = new.owned.get_mut(later_index)
        {
            pairs.push(RegionPair {
                earlier: mem::take(earlier),
                later: mem::take(later),
            });
        }
    }
    pairs
}

fn key(region: &ElementRegion) -> (u8, Option<&str>, usize) {
    let kind = match region.0 {
        ElementRegionKind::Root => 0,
        ElementRegionKind::Instance => 1,
        ElementRegionKind::Slot => 2,
    };
    (kind, region.1.as_deref(), region.2)
}

struct Groups<'a> {
    entry: Vec<Row<'a>>,
    owned: Vec<Vec<Row<'a>>>,
}

fn group_rows(map: &ElementMapV1) -> Groups<'_> {
    let mut groups = Groups {
        entry: Vec::new(),
        owned: vec![Vec::new(); map.regions.len()],
    };
    for (number, record) in map.rows.iter().enumerate() {
        let row = Row::new(map, number, record);
        if let Some(owner) = record.3.and_then(|region| groups.owned.get_mut(region)) {
            owner.push(row);
        } else {
            groups.entry.push(row);
        }
    }
    groups
}
