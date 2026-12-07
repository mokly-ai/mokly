//! Decode component instance props without buffering each tagged value.

use std::collections::BTreeMap;
use std::fmt;

use mokly_model::wire_props::ComponentWireValue;
use serde::de::{self, DeserializeSeed, Deserializer, IgnoredAny, MapAccess, Visitor};

use crate::draft_props_values::ValueSeed;

const INVALID: &str = "data did not match any variant of untagged enum ComponentWireValue";

/// Deserialize the props map with one visitor for each tagged value.
pub(crate) fn deserialize<'de, D>(
    deserializer: D,
) -> Result<BTreeMap<String, ComponentWireValue>, D::Error>
where
    D: Deserializer<'de>,
{
    deserializer.deserialize_map(PropsVisitor)
}

/// The one error of every malformed tagged value, as the derived untagged decode gives it.
pub(crate) fn invalid<E: de::Error>() -> E {
    E::custom(INVALID)
}

/// One accepted component prop tag.
#[derive(Clone, Copy)]
pub(crate) enum Tag {
    /// A null value.
    Null,
    /// A boolean value.
    Boolean,
    /// A number text value.
    Number,
    /// A string value.
    String,
    /// An array value.
    Array,
    /// An object pair array.
    Object,
}

fn tag<E: de::Error>(value: &str) -> Result<Tag, E> {
    match value {
        "null" => Ok(Tag::Null),
        "boolean" => Ok(Tag::Boolean),
        "number" => Ok(Tag::Number),
        "string" => Ok(Tag::String),
        "array" => Ok(Tag::Array),
        "object" => Ok(Tag::Object),
        _ => Err(invalid()),
    }
}

struct PropsVisitor;

impl<'de> Visitor<'de> for PropsVisitor {
    type Value = BTreeMap<String, ComponentWireValue>;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a map")
    }

    fn visit_map<A>(self, mut map: A) -> Result<Self::Value, A::Error>
    where
        A: MapAccess<'de>,
    {
        let mut props = BTreeMap::new();
        while let Some(key) = map.next_key::<String>()? {
            let value = map.next_value_seed(ValueSeed).map_err(|_| invalid())?;
            props.insert(key, value);
        }
        Ok(props)
    }
}

/// Seed for a string or one-entry map tag.
pub(crate) struct TagValueSeed;

impl<'de> DeserializeSeed<'de> for TagValueSeed {
    type Value = Tag;

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_any(TagValueVisitor)
    }
}

struct TagValueVisitor;

impl<'de> Visitor<'de> for TagValueVisitor {
    type Value = Tag;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a component prop tag")
    }

    fn visit_borrowed_str<E>(self, value: &'de str) -> Result<Self::Value, E>
    where
        E: de::Error,
    {
        tag(value)
    }

    fn visit_str<E>(self, value: &str) -> Result<Self::Value, E>
    where
        E: de::Error,
    {
        tag(value)
    }

    fn visit_string<E>(self, value: String) -> Result<Self::Value, E>
    where
        E: de::Error,
    {
        tag(&value)
    }

    fn visit_map<A>(self, mut map: A) -> Result<Self::Value, A::Error>
    where
        A: MapAccess<'de>,
    {
        let value = map
            .next_key_seed(TagSeed)
            .map_err(|_| invalid())?
            .ok_or_else(invalid)?;
        map.next_value_seed(NullSeed).map_err(|_| invalid())?;
        if map
            .next_key::<IgnoredAny>()
            .map_err(|_| invalid())?
            .is_some()
        {
            return Err(invalid());
        }
        Ok(value)
    }
}

struct TagSeed;

impl<'de> DeserializeSeed<'de> for TagSeed {
    type Value = Tag;

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_identifier(TagVisitor)
    }
}

struct TagVisitor;

impl<'de> Visitor<'de> for TagVisitor {
    type Value = Tag;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a component prop tag name")
    }

    fn visit_borrowed_str<E>(self, value: &'de str) -> Result<Self::Value, E>
    where
        E: de::Error,
    {
        tag(value)
    }

    fn visit_str<E>(self, value: &str) -> Result<Self::Value, E>
    where
        E: de::Error,
    {
        tag(value)
    }

    fn visit_string<E>(self, value: String) -> Result<Self::Value, E>
    where
        E: de::Error,
    {
        tag(&value)
    }
}

struct NullSeed;

impl<'de> DeserializeSeed<'de> for NullSeed {
    type Value = ();

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_unit(NullVisitor)
    }
}

struct NullVisitor;

impl<'de> Visitor<'de> for NullVisitor {
    type Value = ();

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("null")
    }

    fn visit_unit<E>(self) -> Result<Self::Value, E>
    where
        E: de::Error,
    {
        Ok(())
    }
}
