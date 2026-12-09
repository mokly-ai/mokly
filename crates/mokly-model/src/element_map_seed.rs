//! Serde seeds that reserve owned element-map data before allocating it.

use std::cell::{Cell, RefCell};
use std::fmt::Formatter;

use serde::Deserializer;
use serde::de::{DeserializeSeed, Error, SeqAccess, Visitor};

use crate::element_map::{ElementPlace, ElementRegion, ElementRegionKind};
use crate::element_map_memory::{BudgetVec, LookupBudget, MemoryLease, MemoryLimit};
use crate::element_map_wire::{WireTuple, deserialize_region_kind};

pub(super) struct DecodeMemory<'a> {
    pub(super) budget: &'a LookupBudget,
    strings: RefCell<MemoryLease>,
    refused: Cell<bool>,
}

impl<'a> DecodeMemory<'a> {
    pub(super) fn new(budget: &'a LookupBudget) -> Self {
        Self {
            budget,
            strings: RefCell::new(budget.lease()),
            refused: Cell::new(false),
        }
    }

    pub(super) fn refused(&self) -> bool {
        self.refused.get()
    }

    pub(super) fn into_strings(self) -> MemoryLease {
        self.strings.into_inner()
    }

    fn checked<T, E: Error>(&self, value: Result<T, MemoryLimit>) -> Result<T, E> {
        match value {
            Ok(value) => Ok(value),
            Err(MemoryLimit) => {
                self.refused.set(true);
                Err(E::custom("element map memory budget exceeded"))
            }
        }
    }
}

pub(super) struct TableSeed<'a, S, const SLOT: u64> {
    pub(super) memory: &'a DecodeMemory<'a>,
    pub(super) item: S,
}

impl<'de, S: DeserializeSeed<'de> + Copy, const SLOT: u64> DeserializeSeed<'de>
    for TableSeed<'_, S, SLOT>
{
    type Value = BudgetVec<S::Value, SLOT>;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        deserializer.deserialize_any(self)
    }
}

impl<'de, S: DeserializeSeed<'de> + Copy, const SLOT: u64> Visitor<'de> for TableSeed<'_, S, SLOT> {
    type Value = BudgetVec<S::Value, SLOT>;

    fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("an element map array")
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut sequence: A) -> Result<Self::Value, A::Error> {
        let mut values = BudgetVec::new(self.memory.budget);
        while let Some(value) = sequence.next_element_seed(self.item)? {
            self.memory.checked(values.push(value))?;
        }
        Ok(values)
    }

    fn visit_str<E: Error>(self, _: &str) -> Result<Self::Value, E> {
        Err(E::custom("expected an element map array"))
    }
}

#[derive(Clone, Copy)]
pub(super) struct StringSeed<'a>(pub(super) &'a DecodeMemory<'a>);

impl<'de> DeserializeSeed<'de> for StringSeed<'_> {
    type Value = String;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<String, D::Error> {
        deserializer.deserialize_str(self)
    }
}

impl Visitor<'_> for StringSeed<'_> {
    type Value = String;

    fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("an element map string")
    }

    fn visit_str<E: Error>(self, value: &str) -> Result<String, E> {
        self.0
            .checked(self.0.strings.borrow_mut().copy_string(value))
    }
}

struct KeySeed<'a>(StringSeed<'a>);

impl<'de> DeserializeSeed<'de> for KeySeed<'_> {
    type Value = Option<String>;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        deserializer.deserialize_option(self)
    }
}

impl<'de> Visitor<'de> for KeySeed<'_> {
    type Value = Option<String>;

    fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("a region key or null")
    }

    fn visit_none<E: Error>(self) -> Result<Self::Value, E> {
        Ok(None)
    }

    fn visit_unit<E: Error>(self) -> Result<Self::Value, E> {
        self.visit_none()
    }

    fn visit_some<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        self.0.deserialize(deserializer).map(Some)
    }
}

#[derive(Clone, Copy)]
pub(super) struct RegionSeed<'a>(pub(super) &'a DecodeMemory<'a>);

impl<'de> DeserializeSeed<'de> for RegionSeed<'_> {
    type Value = ElementRegion;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        deserializer.deserialize_any(self)
    }
}

impl<'de> Visitor<'de> for RegionSeed<'_> {
    type Value = ElementRegion;

    fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("an element map region tuple")
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut sequence: A) -> Result<Self::Value, A::Error> {
        let kind = sequence
            .next_element_seed(KindSeed)?
            .ok_or_else(|| A::Error::invalid_length(0, &self))?;
        let key = sequence
            .next_element_seed(KeySeed(StringSeed(self.0)))?
            .ok_or_else(|| A::Error::invalid_length(1, &self))?;
        let place = sequence
            .next_element::<Option<WireTuple<ElementPlace>>>()?
            .ok_or_else(|| A::Error::invalid_length(2, &self))?;
        Ok(ElementRegion(kind, key, place.map(|place| place.0)))
    }

    fn visit_str<E: Error>(self, _: &str) -> Result<Self::Value, E> {
        Err(E::custom("expected an element map region tuple"))
    }
}

struct KindSeed;

impl<'de> DeserializeSeed<'de> for KindSeed {
    type Value = ElementRegionKind;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        deserialize_region_kind(deserializer)
    }
}
