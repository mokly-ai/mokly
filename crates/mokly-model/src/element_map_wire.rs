//! Serde visitors for fixed tuples and region kinds in element maps.

use std::fmt::Formatter;
use std::marker::PhantomData;

use serde::de::value::SeqAccessDeserializer;
use serde::de::{Error, SeqAccess, Visitor};
use serde::{Deserialize, Deserializer};

use crate::element_map::{ElementRegionKind, ElementSource};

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
