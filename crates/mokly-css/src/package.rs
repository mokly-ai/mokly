//! Decode package stylesheet entrypoints at the external JSON boundary.

use std::fmt;
use std::iter;

use serde::Deserialize;
use serde::de::{Deserializer, MapAccess, SeqAccess, Visitor};

use crate::resolution::Resolution;

pub(crate) struct Package {
    pub(crate) mains: Vec<String>,
    /// The `exports` field. A `null` counts as absent.
    pub(crate) exports: Option<Json>,
}

/// A manifest value that keeps the order and every repeated key of each object.
pub(crate) enum Json {
    Null,
    Text(String),
    List(Vec<Json>),
    Map(Vec<(String, Json)>),
    /// A Boolean or a number, which no package field uses.
    Other,
}

impl Package {
    pub(crate) fn parse(bytes: &[u8], settings: &Resolution) -> Option<Self> {
        let Json::Map(mut entries) = serde_json::from_slice(bytes).ok()? else {
            return Some(Self {
                mains: Vec::new(),
                exports: None,
            });
        };
        let fields = if settings.main_fields.is_empty() {
            vec!["style", "main", "module"]
        } else {
            iter::once("style")
                .chain(settings.main_fields.iter().map(String::as_str))
                .collect()
        };
        let mains = fields
            .into_iter()
            .filter_map(
                |field| match &entries.iter().find(|(name, _)| name == field)?.1 {
                    Json::Text(path) => Some(path.clone()),
                    _ => None,
                },
            )
            .collect();
        let exports = entries
            .iter()
            .position(|(name, _)| name == "exports")
            .map(|index| entries.swap_remove(index).1)
            .filter(|exports| !matches!(exports, Json::Null));
        Some(Self { mains, exports })
    }
}

impl<'de> Deserialize<'de> for Json {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(JsonVisitor)
    }
}

struct JsonVisitor;

impl<'de> Visitor<'de> for JsonVisitor {
    type Value = Json;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a JSON value")
    }

    fn visit_unit<E>(self) -> Result<Json, E> {
        Ok(Json::Null)
    }

    fn visit_bool<E>(self, _: bool) -> Result<Json, E> {
        Ok(Json::Other)
    }

    fn visit_i64<E>(self, _: i64) -> Result<Json, E> {
        Ok(Json::Other)
    }

    fn visit_u64<E>(self, _: u64) -> Result<Json, E> {
        Ok(Json::Other)
    }

    fn visit_f64<E>(self, _: f64) -> Result<Json, E> {
        Ok(Json::Other)
    }

    fn visit_str<E>(self, text: &str) -> Result<Json, E> {
        Ok(Json::Text(text.into()))
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut items: A) -> Result<Json, A::Error> {
        let mut list = Vec::new();
        while let Some(item) = items.next_element()? {
            list.push(item);
        }
        Ok(Json::List(list))
    }

    fn visit_map<A: MapAccess<'de>>(self, mut entries: A) -> Result<Json, A::Error> {
        let mut map = Vec::new();
        while let Some(entry) = entries.next_entry()? {
            map.push(entry);
        }
        Ok(Json::Map(map))
    }
}
