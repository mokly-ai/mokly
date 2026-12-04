//! Wire shape and relationship checks for a current-version element map.

use crate::element_map::{
    ElementMapV1, ElementPlace, ElementRegion, ElementRegionKind, ElementRow, ElementSource,
    FNV1A_OFFSET_BASIS, MAX_ELEMENTS, contract, extend_tag_checksum, tag_digest,
};
use crate::element_map_memory::{BudgetVec, LookupBudget};
use crate::paths::is_repository_path;
use crate::public_validation::hash;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

/// Check the bounds and relationships that the wire types do not express.
pub(super) fn validate(map: &ElementMapV1, budget: &LookupBudget) -> Result<(), ReadError> {
    if map.rows.len() > MAX_ELEMENTS {
        return Err(contract(ContractViolation::ElementRows));
    }
    if map.count != map.rows.len() {
        return Err(contract(ContractViolation::ElementCount));
    }
    validate_regions(&map.regions)?;
    let mut checksum = FNV1A_OFFSET_BASIS;
    let mut tag_digests = BudgetVec::<Option<u32>, 8>::from_fn(budget, map.strings.len(), || None)?;
    let mut checked_paths = BudgetVec::<bool, 1>::from_fn(budget, map.strings.len(), || false)?;
    let mut open_elements = BudgetVec::<usize, 8>::new(budget);
    for (number, ElementRow(tag, namespace, parent, region, id, class_name, source, _)) in
        map.rows.iter().enumerate()
    {
        if *namespace > 2
            || source
                .as_ref()
                .is_some_and(|source| source.1 == 0 || source.2 == 0)
        {
            return Err(contract(ContractViolation::ElementShape));
        }
        let Some(tag_name) = map.strings.get(*tag) else {
            return Err(contract(ContractViolation::ElementReference));
        };
        let string_indexes = [*id, *class_name, source.as_ref().map(|source| source.0)];
        if string_indexes
            .into_iter()
            .flatten()
            .any(|index| index >= map.strings.len())
            || region.is_some_and(|index| index >= map.regions.len())
        {
            return Err(contract(ContractViolation::ElementReference));
        }
        if let Some(parent) = *parent {
            while open_elements.last().is_some_and(|open| *open != parent) {
                open_elements.pop();
            }
            if open_elements.is_empty() {
                return Err(contract(ContractViolation::ElementParent));
            }
            if let Some(parent_owner) = map.rows[parent].3
                && region.is_none_or(|owner| owner < parent_owner)
            {
                return Err(contract(ContractViolation::ElementOwner));
            }
        } else {
            open_elements.clear();
        }
        open_elements.push(number)?;
        if let Some(ElementSource(path, _, _)) = source
            && !checked_paths[*path]
        {
            if !is_repository_path(&map.strings[*path]) {
                return Err(contract(ContractViolation::ElementSourcePath));
            }
            checked_paths[*path] = true;
        }
        let digest = tag_digests[*tag].get_or_insert_with(|| tag_digest(tag_name));
        checksum = extend_tag_checksum(checksum, *digest);
    }
    if checksum != map.tag_checksum {
        return Err(contract(ContractViolation::ElementChecksum));
    }
    validate_places(map, budget)
}

/// Check region identities.
fn validate_regions(regions: &[ElementRegion]) -> Result<(), ReadError> {
    for (index, ElementRegion(kind, key, _)) in regions.iter().enumerate() {
        let valid = match kind {
            ElementRegionKind::Root => index == 0 && key.is_none(),
            ElementRegionKind::Instance | ElementRegionKind::Slot => {
                key.as_deref().is_some_and(hash)
            }
        };
        if !valid {
            return Err(contract(ContractViolation::ElementRegion));
        }
    }
    Ok(())
}

/// Check places after the parent and owner indexes of all rows are valid.
fn validate_places(map: &ElementMapV1, budget: &LookupBudget) -> Result<(), ReadError> {
    let mut places = map.regions.iter().filter_map(|region| region.2).peekable();
    if places.peek().is_none() {
        return Ok(());
    }

    let mut child_counts = BudgetVec::<usize, 8>::from_fn(budget, map.count, || 0)?;
    let mut body_children = 0;
    for row in &map.rows {
        match row.2 {
            Some(parent) => child_counts[parent] += 1,
            None => body_children += 1,
        }
        if row.3.is_some_and(|region| map.regions[region].2.is_some()) {
            return Err(contract(ContractViolation::ElementPlace));
        }
    }

    for ElementPlace(parent, position) in places {
        let children = match parent {
            Some(parent) => *child_counts
                .get(parent)
                .ok_or_else(|| contract(ContractViolation::ElementPlace))?,
            None => body_children,
        };
        if position > children {
            return Err(contract(ContractViolation::ElementPlace));
        }
    }
    Ok(())
}
