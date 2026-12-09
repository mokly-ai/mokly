//! Serde visitors for portable numbers and fixed tuples in element maps.

use std::fmt::Formatter;
use std::marker::PhantomData;

use serde::de::value::SeqAccessDeserializer;
use serde::de::{Error, SeqAccess, Visitor};
use serde::{Deserialize, Deserializer};

use crate::element_map::{ElementRegionKind, ElementSource};

const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;

/// A non-negative JSON integer within the binary64 safe range.
pub(super) struct WireNumber<T>(pub(super) T);

impl<'de, T: TryFrom<u64>> Deserialize<'de> for WireNumber<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(NumberVisitor(PhantomData))
    }
}

struct NumberVisitor<T>(PhantomData<T>);

impl<T: TryFrom<u64>> Visitor<'_> for NumberVisitor<T> {
    type Value = WireNumber<T>;

    fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("a non-negative safe integer")
    }

    fn visit_f64<E: Error>(self, value: f64) -> Result<Self::Value, E> {
        if !(0.0..=MAX_SAFE_INTEGER).contains(&value) || value.fract() != 0.0 {
            return Err(E::custom("expected a non-negative safe integer"));
        }
        let Ok(integer) = T::try_from(value as u64) else {
            return Err(E::custom("integer exceeds field range"));
        };
        Ok(WireNumber(integer))
    }

    fn visit_u64<E: Error>(self, value: u64) -> Result<Self::Value, E> {
        self.visit_f64(value as f64)
    }

    fn visit_i64<E: Error>(self, value: i64) -> Result<Self::Value, E> {
        self.visit_f64(value as f64)
    }

    fn visit_str<E: Error>(self, _: &str) -> Result<Self::Value, E> {
        Err(E::custom("expected a non-negative safe integer"))
    }
}

/// Decode a portable integer into the field's type.
pub(super) fn deserialize_integer<'de, D, T>(deserializer: D) -> Result<T, D::Error>
where
    D: Deserializer<'de>,
    T: TryFrom<u64>,
{
    let WireNumber(value) = WireNumber::deserialize(deserializer)?;
    Ok(value)
}

/// Decode a portable integer or null.
pub(super) fn deserialize_optional_integer<'de, D, T>(
    deserializer: D,
) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: TryFrom<u64>,
{
    Ok(Option::<WireNumber<T>>::deserialize(deserializer)?.map(|value| value.0))
}

/// Decode a tuple with a bounded error on an unexpected string.
pub(super) struct WireTuple<T>(pub(super) T);

impl<'de, T: Deserialize<'de>> Deserialize<'de> for WireTuple<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(TupleVisitor(PhantomData))
    }
}

struct TupleVisitor<T>(PhantomData<T>);

impl<'de, T: Deserialize<'de>> Visitor<'de> for TupleVisitor<T> {
    type Value = WireTuple<T>;

    fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("an element map tuple")
    }

    fn visit_seq<A: SeqAccess<'de>>(self, sequence: A) -> Result<Self::Value, A::Error> {
        T::deserialize(SeqAccessDeserializer::new(sequence)).map(WireTuple)
    }

    fn visit_str<E: Error>(self, _: &str) -> Result<Self::Value, E> {
        Err(E::custom("expected an element map tuple"))
    }
}

/// Decode an optional source tuple with the same array check as a row.
pub(super) fn deserialize_source<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<ElementSource>, D::Error> {
    Ok(Option::<WireTuple<ElementSource>>::deserialize(deserializer)?.map(|source| source.0))
}

/// Decode a region kind from its string form.
pub(super) fn deserialize_region_kind<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<ElementRegionKind, D::Error> {
    struct Kind;

    impl Visitor<'_> for Kind {
        type Value = ElementRegionKind;

        fn expecting(&self, formatter: &mut Formatter<'_>) -> std::fmt::Result {
            formatter.write_str("a region kind string")
        }

        fn visit_str<E: Error>(self, name: &str) -> Result<Self::Value, E> {
            match name {
                "root" => Ok(ElementRegionKind::Root),
                "instance" => Ok(ElementRegionKind::Instance),
                "slot" => Ok(ElementRegionKind::Slot),
                _ => Err(E::custom("unknown element map region kind")),
            }
        }
    }

    deserializer.deserialize_str(Kind)
}
