//! Wire shape and relationship checks for a current-version element map.

use std::fmt::Formatter;

use serde::de::value::StrDeserializer;
use serde::de::{Error, Visitor};
use serde::{Deserialize, Deserializer};

use crate::element_map::{
    ElementMapV1, ElementPlace, ElementRegion, ElementRegionKind, ElementRow, ElementSource,
    FNV1A_OFFSET_BASIS, MAX_ELEMENTS, extend_tag_checksum, tag_digest,
};
use crate::paths::is_repository_path;
use crate::public_validation::hash;
use crate::read_contract::ContractViolation;

const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;

/// Decode a non-negative JSON integer within the binary64 safe range.
pub(super) fn deserialize_integer<'de, D, T>(deserializer: D) -> Result<T, D::Error>
where
    D: Deserializer<'de>,
    T: TryFrom<u64>,
{
    check_integer(f64::deserialize(deserializer)?)
}

/// Decode the same integer values or null.
pub(super) fn deserialize_optional_integer<'de, D, T>(
    deserializer: D,
) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: TryFrom<u64>,
{
    Option::<f64>::deserialize(deserializer)?
        .map(check_integer)
        .transpose()
}

fn check_integer<T: TryFrom<u64>, E: Error>(value: f64) -> Result<T, E> {
    if !(0.0..=MAX_SAFE_INTEGER).contains(&value) || value.fract() != 0.0 {
        return Err(E::custom("expected a non-negative safe integer"));
    }
    let Ok(integer) = T::try_from(value as u64) else {
        return Err(E::custom("integer exceeds field range"));
    };
    Ok(integer)
}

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
    validate_regions(&map.regions)?;
    let mut checksum = FNV1A_OFFSET_BASIS;
    let mut tag_digests = vec![None; map.strings.len()];
    let mut checked_paths = vec![false; map.strings.len()];
    let mut open_elements = Vec::new();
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
        let Some(tag_name) = map.strings.get(*tag) else {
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
        if let Some(parent) = *parent {
            while open_elements.last().is_some_and(|open| *open != parent) {
                open_elements.pop();
            }
            if open_elements.is_empty() {
                return Err(ContractViolation::ElementParent);
            }
            if let Some(parent_owner) = map.rows[parent].3
                && region.is_none_or(|owner| owner < parent_owner)
            {
                return Err(ContractViolation::ElementOwner);
            }
        } else {
            open_elements.clear();
        }
        open_elements.push(number);
        if let Some(ElementSource(path, _, _)) = source
            && !checked_paths[*path]
        {
            if !is_repository_path(&map.strings[*path]) {
                return Err(ContractViolation::ElementSourcePath);
            }
            checked_paths[*path] = true;
        }
        let digest = tag_digests[*tag].get_or_insert_with(|| tag_digest(tag_name));
        checksum = extend_tag_checksum(checksum, *digest);
    }
    if checksum != map.tag_checksum {
        return Err(ContractViolation::ElementChecksum);
    }
    validate_places(map)
}

/// Check region identities.
fn validate_regions(regions: &[ElementRegion]) -> Result<(), ContractViolation> {
    for (index, ElementRegion(kind, key, _)) in regions.iter().enumerate() {
        let valid = match kind {
            ElementRegionKind::Root => index == 0 && key.is_none(),
            ElementRegionKind::Instance | ElementRegionKind::Slot => {
                key.as_deref().is_some_and(hash)
            }
        };
        if !valid {
            return Err(ContractViolation::ElementRegion);
        }
    }
    Ok(())
}

/// Check places after the parent and owner indexes of all rows are valid.
fn validate_places(map: &ElementMapV1) -> Result<(), ContractViolation> {
    let mut places = map.regions.iter().filter_map(|region| region.2).peekable();
    if places.peek().is_none() {
        return Ok(());
    }

    let mut child_counts = vec![0; map.count];
    let mut body_children = 0;
    for row in &map.rows {
        match row.2 {
            Some(parent) => child_counts[parent] += 1,
            None => body_children += 1,
        }
        if row.3.is_some_and(|region| map.regions[region].2.is_some()) {
            return Err(ContractViolation::ElementPlace);
        }
    }

    for ElementPlace(parent, position) in places {
        let children = match parent {
            Some(parent) => *child_counts
                .get(parent)
                .ok_or(ContractViolation::ElementPlace)?,
            None => body_children,
        };
        if position > children {
            return Err(ContractViolation::ElementPlace);
        }
    }
    Ok(())
}
