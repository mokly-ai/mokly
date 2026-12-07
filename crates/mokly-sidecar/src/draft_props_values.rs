//! Decode tagged array and object prop values.

use std::fmt;

use mokly_model::wire_props::{
    ArrayTag, BooleanTag, ComponentWireValue, NullTag, NumberTag, ObjectTag, StringTag,
};
use serde::de::{Deserialize, DeserializeSeed, Deserializer, IgnoredAny, SeqAccess, Visitor};

use crate::draft_props::{Tag, TagValueSeed, invalid};

/// Seed for one tagged component value.
pub(crate) struct ValueSeed;

impl<'de> DeserializeSeed<'de> for ValueSeed {
    type Value = ComponentWireValue;

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_any(ValueVisitor)
    }
}

struct ValueVisitor;

impl<'de> Visitor<'de> for ValueVisitor {
    type Value = ComponentWireValue;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a tagged component prop value")
    }

    fn visit_seq<A>(self, mut sequence: A) -> Result<Self::Value, A::Error>
    where
        A: SeqAccess<'de>,
    {
        let tag = sequence
            .next_element_seed(TagValueSeed)
            .map_err(|_| invalid())?
            .ok_or_else(invalid)?;
        match tag {
            Tag::Null => {
                ensure_end(&mut sequence)?;
                Ok(ComponentWireValue::Null([NullTag::Value]))
            }
            Tag::Boolean => {
                let value = next::<_, bool>(&mut sequence)?;
                ensure_end(&mut sequence)?;
                Ok(ComponentWireValue::Boolean(BooleanTag::Value, value))
            }
            Tag::Number => {
                let value = next::<_, String>(&mut sequence)?;
                ensure_end(&mut sequence)?;
                Ok(ComponentWireValue::Number(NumberTag::Value, value))
            }
            Tag::String => {
                let value = next::<_, String>(&mut sequence)?;
                ensure_end(&mut sequence)?;
                Ok(ComponentWireValue::String(StringTag::Value, value))
            }
            Tag::Array => {
                let values = sequence
                    .next_element_seed(ArraySeed)
                    .map_err(|_| invalid())?
                    .ok_or_else(invalid)?;
                ensure_end(&mut sequence)?;
                Ok(ComponentWireValue::Array(ArrayTag::Value, values))
            }
            Tag::Object => {
                let values = sequence
                    .next_element_seed(PairsSeed)
                    .map_err(|_| invalid())?
                    .ok_or_else(invalid)?;
                ensure_end(&mut sequence)?;
                Ok(ComponentWireValue::Object(ObjectTag::Value, values))
            }
        }
    }
}

struct ArraySeed;

impl<'de> DeserializeSeed<'de> for ArraySeed {
    type Value = Vec<ComponentWireValue>;

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_seq(ArrayVisitor)
    }
}

struct ArrayVisitor;

impl<'de> Visitor<'de> for ArrayVisitor {
    type Value = Vec<ComponentWireValue>;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an array of tagged component prop values")
    }

    fn visit_seq<A>(self, mut sequence: A) -> Result<Self::Value, A::Error>
    where
        A: SeqAccess<'de>,
    {
        let mut values = Vec::new();
        while let Some(value) = sequence
            .next_element_seed(ValueSeed)
            .map_err(|_| invalid())?
        {
            values.push(value);
        }
        Ok(values)
    }
}

struct PairsSeed;

impl<'de> DeserializeSeed<'de> for PairsSeed {
    type Value = Vec<(String, ComponentWireValue)>;

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_seq(PairsVisitor)
    }
}

struct PairsVisitor;

impl<'de> Visitor<'de> for PairsVisitor {
    type Value = Vec<(String, ComponentWireValue)>;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an array of object key/value pairs")
    }

    fn visit_seq<A>(self, mut sequence: A) -> Result<Self::Value, A::Error>
    where
        A: SeqAccess<'de>,
    {
        let mut values = Vec::new();
        while let Some(pair) = sequence
            .next_element_seed(PairSeed)
            .map_err(|_| invalid())?
        {
            values.push(pair);
        }
        Ok(values)
    }
}

struct PairSeed;

impl<'de> DeserializeSeed<'de> for PairSeed {
    type Value = (String, ComponentWireValue);

    fn deserialize<D>(self, deserializer: D) -> Result<Self::Value, D::Error>
    where
        D: Deserializer<'de>,
    {
        deserializer.deserialize_seq(PairVisitor)
    }
}

struct PairVisitor;

impl<'de> Visitor<'de> for PairVisitor {
    type Value = (String, ComponentWireValue);

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an object key/value pair")
    }

    fn visit_seq<A>(self, mut sequence: A) -> Result<Self::Value, A::Error>
    where
        A: SeqAccess<'de>,
    {
        let key = next::<_, String>(&mut sequence)?;
        let value = sequence
            .next_element_seed(ValueSeed)
            .map_err(|_| invalid())?
            .ok_or_else(invalid)?;
        ensure_end(&mut sequence)?;
        Ok((key, value))
    }
}

fn next<'de, A, T>(sequence: &mut A) -> Result<T, A::Error>
where
    A: SeqAccess<'de>,
    T: Deserialize<'de>,
{
    sequence
        .next_element::<T>()
        .map_err(|_| invalid())?
        .ok_or_else(invalid)
}

fn ensure_end<'de, A>(sequence: &mut A) -> Result<(), A::Error>
where
    A: SeqAccess<'de>,
{
    if sequence
        .next_element::<IgnoredAny>()
        .map_err(|_| invalid())?
        .is_some()
    {
        Err(invalid())
    } else {
        Ok(())
    }
}
