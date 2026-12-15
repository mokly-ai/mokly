//! Postcard's enum tags keep validated prop values and exact number spellings.

use mokly_model::wire_props::{
    ArrayTag, BooleanTag, ComponentWireValue, NullTag, NumberTag, ObjectTag, StringTag,
};
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize)]
pub(crate) enum WireValueRecord {
    Null,
    Boolean(bool),
    Number(String),
    String(String),
    Array(Vec<WireValueRecord>),
    Object(Vec<(String, WireValueRecord)>),
}

impl From<ComponentWireValue> for WireValueRecord {
    fn from(value: ComponentWireValue) -> Self {
        match value {
            ComponentWireValue::Null([NullTag::Value]) => Self::Null,
            ComponentWireValue::Boolean(BooleanTag::Value, value) => Self::Boolean(value),
            ComponentWireValue::Number(NumberTag::Value, value) => Self::Number(value),
            ComponentWireValue::String(StringTag::Value, value) => Self::String(value),
            ComponentWireValue::Array(ArrayTag::Value, items) => {
                Self::Array(items.into_iter().map(Self::from).collect())
            }
            ComponentWireValue::Object(ObjectTag::Value, items) => Self::Object(
                items
                    .into_iter()
                    .map(|(key, value)| (key, Self::from(value)))
                    .collect(),
            ),
        }
    }
}

impl From<WireValueRecord> for ComponentWireValue {
    fn from(value: WireValueRecord) -> Self {
        match value {
            WireValueRecord::Null => Self::Null([NullTag::Value]),
            WireValueRecord::Boolean(value) => Self::Boolean(BooleanTag::Value, value),
            WireValueRecord::Number(value) => Self::Number(NumberTag::Value, value),
            WireValueRecord::String(value) => Self::String(StringTag::Value, value),
            WireValueRecord::Array(items) => {
                Self::Array(ArrayTag::Value, items.into_iter().map(Self::from).collect())
            }
            WireValueRecord::Object(items) => Self::Object(
                ObjectTag::Value,
                items
                    .into_iter()
                    .map(|(key, value)| (key, Self::from(value)))
                    .collect(),
            ),
        }
    }
}
