//! Strict typed JSON decoding and presence-sensitive optional fields.
//!
//! Structs decode from maps and enums decode from literal strings. Optional
//! fields distinguish absence from null, and each scalar keeps the
//! deserializer's type check.
//! `json_guard` owns the budgets and the duplicate-key check before typed decoding.

use std::{fmt, result};

use serde::Deserialize;
use serde::de::{Deserializer, IgnoredAny, MapAccess, SeqAccess, Visitor};

use crate::error::{Rejection, Result, invalid};
use crate::json_guard;
use crate::json_objects::deserializer::ObjectDeserializer;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawVersion {
    #[serde(default, deserialize_with = "optional")]
    schema_version: Option<VersionValue>,
}

/// A document's schema version, classified before its body is typed.
pub(crate) enum SchemaVersion {
    /// The root has no `schemaVersion`.
    Missing,
    /// The version equals the expected integer.
    Supported,
    /// Any other present value; integers are kept for diagnostics.
    Unsupported(Option<u64>),
}

/// Probe a versioned root object, accepting equivalent integer spellings only.
pub(crate) fn schema_version(bytes: &[u8], expected: u64) -> Result<SchemaVersion> {
    Ok(match decode::<RawVersion>(bytes)?.schema_version {
        None => SchemaVersion::Missing,
        Some(VersionValue(version)) if version == Some(expected) => SchemaVersion::Supported,
        Some(VersionValue(version)) => SchemaVersion::Unsupported(version),
    })
}

/// Keep only a present value's integer diagnostic.
struct VersionValue(Option<u64>);

impl<'de> Deserialize<'de> for VersionValue {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> result::Result<Self, D::Error> {
        deserializer.deserialize_any(VersionVisitor)
    }
}

struct VersionVisitor;

impl<'de> Visitor<'de> for VersionVisitor {
    type Value = VersionValue;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a JSON version value")
    }

    fn visit_u64<E>(self, value: u64) -> result::Result<VersionValue, E> {
        Ok(VersionValue(Some(value)))
    }

    fn visit_i64<E>(self, value: i64) -> result::Result<VersionValue, E> {
        Ok(VersionValue(u64::try_from(value).ok()))
    }

    fn visit_f64<E>(self, value: f64) -> result::Result<VersionValue, E> {
        let integer = value.fract() == 0.0 && (0.0..=9_007_199_254_740_991.0).contains(&value);
        Ok(VersionValue(integer.then_some(value as u64)))
    }

    fn visit_unit<E>(self) -> result::Result<VersionValue, E> {
        Ok(VersionValue(None))
    }

    fn visit_bool<E>(self, _: bool) -> result::Result<VersionValue, E> {
        Ok(VersionValue(None))
    }

    fn visit_str<E>(self, _: &str) -> result::Result<VersionValue, E> {
        Ok(VersionValue(None))
    }

    fn visit_seq<A: SeqAccess<'de>>(
        self,
        mut sequence: A,
    ) -> result::Result<VersionValue, A::Error> {
        while sequence.next_element::<IgnoredAny>()?.is_some() {}
        Ok(VersionValue(None))
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> result::Result<VersionValue, A::Error> {
        while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
        Ok(VersionValue(None))
    }
}

pub(crate) fn decode<'de, T: Deserialize<'de>>(bytes: &'de [u8]) -> Result<T> {
    json_guard::check(bytes)?;
    let mut typed = serde_json::Deserializer::from_slice(bytes);
    typed.disable_recursion_limit();
    match T::deserialize(ObjectDeserializer(&mut typed)) {
        Ok(value) => Ok(value),
        Err(_) => Err(invalid(Rejection::Json)),
    }
}

pub(crate) fn nullable<'de, D: Deserializer<'de>, T: Deserialize<'de>>(
    deserializer: D,
) -> result::Result<Option<T>, D::Error> {
    Option::<T>::deserialize(deserializer)
}

pub(crate) fn optional<'de, D: Deserializer<'de>, T: Deserialize<'de>>(
    deserializer: D,
) -> result::Result<Option<T>, D::Error> {
    Ok(Some(T::deserialize(deserializer)?))
}

#[cfg(test)]
#[path = "_tests_/json_numbers_tests.rs"]
mod json_numbers_tests;

#[cfg(test)]
#[path = "_tests_/json_bounds_tests.rs"]
mod json_bounds_tests;

#[cfg(test)]
#[path = "_tests_/json_objects_tests.rs"]
mod json_objects_tests;
