//! Intern both maps' strings and owner keys in input order.

use mokly_model::element_map::ElementMapV1;
use mokly_model::element_map_memory::{BudgetHashMap, BudgetVec};

use crate::work::{AlignError, Work};

pub(super) type StringId = u32;
pub(super) const EMPTY: StringId = 0;

/// Fixed charge per input slot for capacity and a hash table operation.
const UNITS_PER_STRING: usize = 32;

/// Assign IDs on first use. Reserve for all slots so table growth cannot rehash
/// strings that already paid their byte charge.
pub(super) fn ids(
    earlier: &ElementMapV1,
    later: &ElementMapV1,
    work: &mut Work,
) -> Result<BudgetVec<StringId, 4>, AlignError> {
    let count =
        earlier.strings.len() + later.strings.len() + earlier.regions.len() + later.regions.len();
    work.charge(count * UNITS_PER_STRING)?;
    let mut shared = BudgetHashMap::with_capacity(&work.memory, count)?;
    let mut ids = BudgetVec::with_capacity(&work.memory, count)?;
    let mut next_id = EMPTY + 1;
    for value in values(earlier).chain(values(later)) {
        work.charge(value.len())?;
        let id = shared.get_or_insert_with(value, || {
            if value.is_empty() {
                return EMPTY;
            }
            let id = next_id;
            next_id += 1;
            id
        })?;
        ids.push(*id)?;
    }
    Ok(ids)
}

fn values(map: &ElementMapV1) -> impl Iterator<Item = &str> {
    map.strings.iter().map(String::as_str).chain(
        map.regions
            .iter()
            .map(|region| region.1.as_ref().map_or("", String::as_str)),
    )
}
