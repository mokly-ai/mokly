//! Wire shape and relationship checks for a current-version element map.

use std::collections::HashMap;
use std::fmt::Formatter;

use serde::de::value::StrDeserializer;
use serde::de::{Error, Visitor};
use serde::{Deserialize, Deserializer};

use crate::element_map::{
    ElementMapV1, ElementRegion, ElementRegionKind, ElementRow, ElementSource, FNV1A_OFFSET_BASIS,
    MAX_ELEMENTS, checksum_tag,
};
use crate::paths::is_repository_path;
use crate::read_contract::ContractViolation;

/// Decode region kinds from their string form.
pub(super) fn deserialize_region_kind<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<ElementRegionKind, D::Error> {
    struct RegionKindVisitor;

    impl Visitor<'_> for RegionKindVisitor {
        type Value = ElementRegionKind;

        fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
            formatter.write_str("a region kind string")
        }

        fn visit_str<E: Error>(self, name: &str) -> Result<Self::Value, E> {
            ElementRegionKind::deserialize(StrDeserializer::new(name))
        }
    }

    deserializer.deserialize_str(RegionKindVisitor)
}

/// Check the bounds and relationships that the wire types do not express.
pub(super) fn validate(map: &ElementMapV1) -> Result<(), ContractViolation> {
    if map.rows.len() > MAX_ELEMENTS {
        return Err(ContractViolation::ElementRows);
    }
    if map.count != map.rows.len() {
        return Err(ContractViolation::ElementCount);
    }
    validate_placements(&map.regions)?;
    let mut checksum = FNV1A_OFFSET_BASIS;
    let mut checked_paths = vec![false; map.strings.len()];
    for (number, ElementRow(tag, namespace, parent, region, id, class_name, source, _)) in
        map.rows.iter().enumerate()
    {
        if *namespace > 2
            || source
                .as_ref()
                .is_some_and(|source| source.1 == 0 || source.2 == 0)
        {
            return Err(ContractViolation::ElementShape);
        }
        let Some(tag) = map.strings.get(*tag) else {
            return Err(ContractViolation::ElementReference);
        };
        let string_indexes = [*id, *class_name, source.as_ref().map(|source| source.0)];
        if string_indexes
            .into_iter()
            .flatten()
            .any(|index| index >= map.strings.len())
            || region.is_some_and(|index| index >= map.regions.len())
        {
            return Err(ContractViolation::ElementReference);
        }
        if parent.is_some_and(|parent| parent >= number) {
            return Err(ContractViolation::ElementParent);
        }
        if let Some(ElementSource(path, _, _)) = source
            && !checked_paths[*path]
        {
            if !is_repository_path(&map.strings[*path]) {
                return Err(ContractViolation::ElementSourcePath);
            }
            checked_paths[*path] = true;
        }
        checksum = checksum_tag(checksum, tag);
    }
    if checksum != map.tag_checksum {
        return Err(ContractViolation::ElementChecksum);
    }
    Ok(())
}

/// Count placements in region order. Reserve space to avoid rehashing keys.
fn validate_placements(regions: &[ElementRegion]) -> Result<(), ContractViolation> {
    let mut next_placements = HashMap::with_capacity(regions.len());
    for ElementRegion(kind, key, placement) in regions {
        let next = next_placements.entry((*kind, key.as_deref())).or_insert(0);
        if *placement != *next {
            return Err(ContractViolation::ElementPlacement);
        }
        *next += 1;
    }
    Ok(())
}
