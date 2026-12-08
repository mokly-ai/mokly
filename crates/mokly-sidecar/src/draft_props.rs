//! Decode component instance props without buffering each tagged value.

use std::collections::BTreeMap;
use std::fmt;

use mokly_model::wire_props::ComponentWireValue;
use serde::Deserialize;
use serde::de::{self, Deserializer, MapAccess, Visitor};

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

/// One accepted component prop tag. Serde reads it as the tag name, or as a
/// map with one entry whose key is the tag name and whose value is null, as
/// the derived tag enums of `ComponentWireValue` do.
#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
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
