//! Version gating and seeded decoding of the map's owned tables.

use std::fmt::Formatter;
use std::marker::PhantomData;

use serde::de::{DeserializeSeed, Error, IgnoredAny, MapAccess, Visitor};
use serde::{Deserialize, Deserializer};
use serde_json::value::RawValue;

use crate::element_map::{BOUNDARY, ElementMapV1, ElementRegion, ElementRow, too_large};
use crate::element_map_memory::{BudgetVec, LookupBudget, MemoryLease};
use crate::element_map_seed::{DecodeMemory, RegionSeed, StringSeed, TableSeed};
use crate::element_map_wire::WireTuple;
use crate::json_integer::{WireNumber, deserialize_integer};
use crate::readers::ReadError;
use crate::versions::ELEMENT_MAP;

/// Check the version with the existing borrowed probe before decoding records.
pub(super) fn check_version(text: &str, budget: &LookupBudget) -> Result<(), ReadError> {
    let version: Version<'_> = {
        let _scratch = budget.decoder(text.len())?;
        match serde_json::from_str(text) {
            Ok(version) => version,
            Err(source) => return Err(invalid(source)),
        }
    };
    let received = if let Some(raw) = version.schema_version {
        let _scratch = budget.decoder(raw.get().len())?;
        deserialize_integer(&mut serde_json::Deserializer::from_str(raw.get())).ok()
    } else {
        None
    };
    if received != Some(u64::from(ELEMENT_MAP)) {
        return Err(ReadError::Version {
            boundary: BOUNDARY,
            expected: ELEMENT_MAP,
            received,
        });
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Version<'a> {
    #[serde(borrow)]
    schema_version: Option<&'a RawValue>,
}

/// Own the records before their reservations so destruction frees the tables first.
pub(super) struct DecodedMap {
    pub(super) map: ElementMapV1,
    pub(super) leases: [MemoryLease; 4],
}

/// Decode and transfer both the records and their reservations.
pub(super) fn decode(text: &str, budget: &LookupBudget) -> Result<DecodedMap, ReadError> {
    let _scratch = budget.decoder(text.len())?;
    let memory = DecodeMemory::new(budget);
    let mut parser = serde_json::Deserializer::from_str(text);
    let (map, [strings, regions, rows]) = match FieldsSeed(&memory).deserialize(&mut parser) {
        Ok(value) => value,
        Err(_) if memory.refused() => return Err(too_large()),
        Err(source) => return Err(invalid(source)),
    };
    let decoded = DecodedMap {
        map,
        leases: [strings, regions, rows, memory.into_strings()],
    };
    match parser.end() {
        Ok(()) => Ok(decoded),
        Err(source) => Err(invalid(source)),
    }
}

fn invalid(source: serde_json::Error) -> ReadError {
    ReadError::Invalid {
        boundary: BOUNDARY,
        source,
    }
}

#[derive(Deserialize)]
#[serde(field_identifier, rename_all = "camelCase")]
enum Field {
    SchemaVersion,
    Count,
    TagChecksum,
    Strings,
    Regions,
    Rows,
    #[serde(other)]
    Other,
}

#[derive(Default)]
struct Fields {
    version: Option<WireNumber<u32>>,
    count: Option<WireNumber<usize>>,
    checksum: Option<WireNumber<u32>>,
    strings: Option<BudgetVec<String, 24>>,
    regions: Option<BudgetVec<ElementRegion, 64>>,
    rows: Option<BudgetVec<ElementRow, 112>>,
}

struct FieldsSeed<'a>(&'a DecodeMemory<'a>);

impl<'de> DeserializeSeed<'de> for FieldsSeed<'_> {
    type Value = (ElementMapV1, [MemoryLease; 3]);

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        deserializer.deserialize_map(self)
    }
}

impl<'de> Visitor<'de> for FieldsSeed<'_> {
    type Value = (ElementMapV1, [MemoryLease; 3]);

    fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("an element map object")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut object: A) -> Result<Self::Value, A::Error> {
        let mut fields = Fields::default();
        let memory = self.0;
        while let Some(field) = object.next_key::<Field>()? {
            match field {
                Field::SchemaVersion => set(
                    &mut object,
                    &mut fields.version,
                    "schemaVersion",
                    PhantomData,
                )?,
                Field::Count => set(&mut object, &mut fields.count, "count", PhantomData)?,
                Field::TagChecksum => set(
                    &mut object,
                    &mut fields.checksum,
                    "tagChecksum",
                    PhantomData,
                )?,
                Field::Strings => set(
                    &mut object,
                    &mut fields.strings,
                    "strings",
                    TableSeed {
                        memory,
                        item: StringSeed(memory),
                    },
                )?,
                Field::Regions => set(
                    &mut object,
                    &mut fields.regions,
                    "regions",
                    TableSeed {
                        memory,
                        item: RegionSeed(memory),
                    },
                )?,
                Field::Rows => set(
                    &mut object,
                    &mut fields.rows,
                    "rows",
                    TableSeed {
                        memory,
                        item: RowSeed,
                    },
                )?,
                Field::Other => {
                    object.next_value::<IgnoredAny>()?;
                }
            }
        }
        fields.finish()
    }
}

impl Fields {
    fn finish<E: Error>(self) -> Result<(ElementMapV1, [MemoryLease; 3]), E> {
        let schema_version = required(self.version, "schemaVersion")?.0;
        let count = required(self.count, "count")?.0;
        let tag_checksum = required(self.checksum, "tagChecksum")?.0;
        let strings = required(self.strings, "strings")?;
        let regions = required(self.regions, "regions")?;
        let rows = required(self.rows, "rows")?;
        let (strings, strings_lease) = strings.into_parts();
        let (regions, regions_lease) = regions.into_parts();
        let (rows, rows_lease) = rows.into_parts();
        Ok((
            ElementMapV1 {
                schema_version,
                count,
                tag_checksum,
                strings,
                regions,
                rows,
            },
            [strings_lease, regions_lease, rows_lease],
        ))
    }
}

fn set<'de, A: MapAccess<'de>, S: DeserializeSeed<'de>>(
    object: &mut A,
    field: &mut Option<S::Value>,
    name: &'static str,
    seed: S,
) -> Result<(), A::Error> {
    if field.is_some() {
        return Err(A::Error::duplicate_field(name));
    }
    *field = Some(object.next_value_seed(seed)?);
    Ok(())
}

fn required<T, E: Error>(field: Option<T>, name: &'static str) -> Result<T, E> {
    field.ok_or_else(|| E::missing_field(name))
}

#[derive(Clone, Copy)]
struct RowSeed;

impl<'de> DeserializeSeed<'de> for RowSeed {
    type Value = ElementRow;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<ElementRow, D::Error> {
        Ok(WireTuple::deserialize(deserializer)?.0)
    }
}
