//! Pair owner regions before comparing their rows.

use std::collections::BTreeMap;
use std::mem;

use mokly_model::element_map::{ElementMapV1, ElementRegion, ElementRegionKind};

use crate::rows::Row;
use crate::strings::{self, StringId};
use crate::work::{AlignError, Work};

pub(super) struct RegionPair {
    pub(super) earlier: Vec<Row>,
    pub(super) later: Vec<Row>,
}

pub(super) fn pairs(
    earlier: &ElementMapV1,
    later: &ElementMapV1,
    work: &mut Work,
) -> Result<Vec<RegionPair>, AlignError> {
    let ids = strings::ids(earlier, later, work)?;
    let (earlier_ids, later_ids) = ids.split_at(earlier.strings.len() + earlier.regions.len());
    let (old_strings, old_owners) = earlier_ids.split_at(earlier.strings.len());
    let (new_strings, new_owners) = later_ids.split_at(later.strings.len());
    let mut old = group_rows(earlier, old_strings, work)?;
    let mut new = group_rows(later, new_strings, work)?;
    let earlier_keys = region_keys(&earlier.regions, old_owners, work)?;
    let later_keys = region_keys(&later.regions, new_owners, work)?;
    let mut pairs = vec![RegionPair {
        earlier: old.entry,
        later: new.entry,
    }];
    for (key, earlier_index) in earlier_keys {
        work.charge(1)?;
        work.lookup(later_keys.len())?;
        if let Some(&later_index) = later_keys.get(&key) {
            pairs.push(RegionPair {
                earlier: mem::take(&mut old.owned[earlier_index]),
                later: mem::take(&mut new.owned[later_index]),
            });
        }
    }
    Ok(pairs)
}

type RegionIdentity = (u8, Option<StringId>);
type RegionKey = (RegionIdentity, usize);

fn region_keys(
    regions: &[ElementRegion],
    ids: &[StringId],
    work: &mut Work,
) -> Result<BTreeMap<RegionKey, usize>, AlignError> {
    let mut keys = BTreeMap::new();
    let mut placements = BTreeMap::new();
    for (index, (region, &id)) in regions.iter().zip(ids).enumerate() {
        let identity = key(region, id);
        work.lookup(placements.len() + 1)?;
        let placement = placements.entry(identity).or_insert(0);
        work.lookup(keys.len() + 1)?;
        keys.insert((identity, *placement), index);
        *placement += 1;
    }
    Ok(keys)
}

fn key(region: &ElementRegion, id: StringId) -> RegionIdentity {
    let kind = match region.0 {
        ElementRegionKind::Root => 0,
        ElementRegionKind::Instance => 1,
        ElementRegionKind::Slot => 2,
    };
    (kind, region.1.as_ref().map(|_| id))
}

struct Groups {
    entry: Vec<Row>,
    owned: Vec<Vec<Row>>,
}

fn group_rows(
    map: &ElementMapV1,
    strings: &[StringId],
    work: &mut Work,
) -> Result<Groups, AlignError> {
    work.charge(map.regions.len() + map.rows.len())?;
    let mut groups = Groups {
        entry: Vec::new(),
        owned: vec![Vec::new(); map.regions.len()],
    };
    for (number, record) in map.rows.iter().enumerate() {
        let group = match record.3 {
            Some(region) => &mut groups.owned[region],
            None => &mut groups.entry,
        };
        group.push(Row::new(strings, number, record));
    }
    Ok(groups)
}
