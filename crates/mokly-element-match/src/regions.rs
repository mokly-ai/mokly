//! Pair owner regions before comparing their rows.

use mokly_model::element_map::{ElementMapV1, ElementRegion, ElementRegionKind};
use mokly_model::element_map_memory::{BudgetTree, BudgetVec, TreePool};

use crate::rows::Row;
use crate::strings::{self, StringId};
use crate::work::{AlignError, Work};

pub(super) struct RegionPair {
    pub(super) earlier: BudgetVec<Row, 56>,
    pub(super) later: BudgetVec<Row, 56>,
}

pub(super) fn pairs(
    earlier: &ElementMapV1,
    later: &ElementMapV1,
    work: &mut Work,
) -> Result<BudgetVec<RegionPair, 96>, AlignError> {
    let ids = strings::ids(earlier, later, work)?;
    let (earlier_ids, later_ids) = ids.split_at(earlier.strings.len() + earlier.regions.len());
    let (old_strings, old_owners) = earlier_ids.split_at(earlier.strings.len());
    let (new_strings, new_owners) = later_ids.split_at(later.strings.len());
    let mut old = group_rows(earlier, old_strings, work)?;
    let mut new = group_rows(later, new_strings, work)?;
    let pool = TreePool::for_regions(&work.memory, earlier.regions.len() + later.regions.len())?;
    let earlier_keys = region_keys(&pool, &earlier.regions, old_owners, work)?;
    let later_keys = region_keys(&pool, &later.regions, new_owners, work)?;
    let mut pairs = BudgetVec::with_capacity(&work.memory, 1)?;
    pairs.push(RegionPair {
        earlier: old.entry,
        later: new.entry,
    })?;
    for (key, earlier_index) in earlier_keys.into_entries() {
        work.charge(1)?;
        work.lookup(later_keys.len())?;
        if let Some(&later_index) = later_keys.get(&key) {
            pairs.push(RegionPair {
                earlier: old.owned[earlier_index].take(),
                later: new.owned[later_index].take(),
            })?;
        }
    }
    Ok(pairs)
}

type RegionIdentity = (u8, Option<StringId>);
type RegionKey = (RegionIdentity, usize);
type RegionKeys<'a> = BudgetTree<'a, RegionKey, usize, 24, 8>;

fn region_keys<'a>(
    pool: &'a TreePool,
    regions: &[ElementRegion],
    ids: &[StringId],
    work: &mut Work,
) -> Result<RegionKeys<'a>, AlignError> {
    let mut keys = pool.tree(regions.len())?;
    let mut placements = pool.tree::<RegionIdentity, usize, 16, 8>(regions.len())?;
    for (index, (region, &id)) in regions.iter().zip(ids).enumerate() {
        let identity = key(region, id);
        work.lookup(placements.len() + 1)?;
        let placement = placements.get_or_insert_with(identity, || 0)?;
        work.lookup(keys.len() + 1)?;
        keys.insert((identity, *placement), index)?;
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
    entry: BudgetVec<Row, 56>,
    owned: BudgetVec<BudgetVec<Row, 56>, 48>,
}

fn group_rows(
    map: &ElementMapV1,
    strings: &[StringId],
    work: &mut Work,
) -> Result<Groups, AlignError> {
    work.charge(map.regions.len() + map.rows.len())?;
    let mut groups = Groups {
        entry: BudgetVec::new(&work.memory),
        owned: BudgetVec::from_fn(&work.memory, map.regions.len(), || {
            BudgetVec::new(&work.memory)
        })?,
    };
    for (number, record) in map.rows.iter().enumerate() {
        let group = match record.3 {
            Some(region) => &mut groups.owned[region],
            None => &mut groups.entry,
        };
        group.push(Row::new(strings, number, record))?;
    }
    Ok(groups)
}
