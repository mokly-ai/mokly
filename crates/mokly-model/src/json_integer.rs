//! Serde decoding for non-negative JSON integers in the binary64 safe range.

use std::fmt::Formatter;
use std::marker::PhantomData;

use serde::de::{Error, Visitor};
use serde::{Deserialize, Deserializer};

const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;

/// A non-negative JSON integer within the binary64 safe range.
pub(crate) struct WireNumber<T>(
    /// The integer converted to the field's type.
    pub(crate) T,
);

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
pub(crate) fn deserialize_integer<'de, D, T>(deserializer: D) -> Result<T, D::Error>
where
    D: Deserializer<'de>,
    T: TryFrom<u64>,
{
    let WireNumber(value) = WireNumber::deserialize(deserializer)?;
    Ok(value)
}

/// Decode a portable integer or null.
pub(crate) fn deserialize_optional_integer<'de, D, T>(
    deserializer: D,
) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: TryFrom<u64>,
{
    Ok(Option::<WireNumber<T>>::deserialize(deserializer)?.map(|value| value.0))
}
