//! Read JSON object fields without collapsing duplicate keys or coercing values.

use std::fmt;

use serde::de::{Deserialize, DeserializeOwned, Deserializer, MapAccess, Visitor};
use serde_json::value::RawValue;

pub(super) struct Fields<'a>(Vec<(String, &'a RawValue)>);

pub(super) enum FieldError {
    Missing,
    Duplicate,
    Invalid,
}

pub(super) trait Scalar: DeserializeOwned {}

impl Scalar for String {}
impl Scalar for Option<String> {}
impl Scalar for u64 {}

impl<'a> Fields<'a> {
    pub(super) fn keys(&self) -> impl Iterator<Item = &str> {
        self.0.iter().map(|(key, _)| key.as_str())
    }

    pub(super) fn one(&self, field: &str) -> Result<&'a RawValue, FieldError> {
        let mut values = self.0.iter().filter(|(key, _)| key == field);
        let (_, value) = values.next().ok_or(FieldError::Missing)?;
        if values.next().is_some() {
            return Err(FieldError::Duplicate);
        }
        Ok(value)
    }

    pub(super) fn object(&self, field: &str) -> Result<Fields<'a>, FieldError> {
        let value = self.one(field)?;
        match serde_json::from_str(value.get()) {
            Ok(fields) => Ok(fields),
            Err(_) => Err(FieldError::Invalid),
        }
    }

    pub(super) fn decode<T: Scalar>(&self, field: &str) -> Result<T, FieldError> {
        let value = self.one(field)?;
        match serde_json::from_str(value.get()) {
            Ok(value) => Ok(value),
            Err(_) => Err(FieldError::Invalid),
        }
    }
}

impl<'de> Deserialize<'de> for Fields<'de> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        struct Object;

        impl<'de> Visitor<'de> for Object {
            type Value = Fields<'de>;

            fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
                formatter.write_str("a JSON object")
            }

            fn visit_map<M: MapAccess<'de>>(self, mut map: M) -> Result<Self::Value, M::Error> {
                let mut fields = Vec::new();
                while let Some(entry) = map.next_entry()? {
                    fields.push(entry);
                }
                Ok(Fields(fields))
            }
        }

        deserializer.deserialize_map(Object)
    }
}
