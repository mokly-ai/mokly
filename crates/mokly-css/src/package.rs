//! Read `package.json` as esbuild does, at the external JSON boundary.

use std::fmt;
use std::iter;

use serde::Deserialize;
use serde::de::{Deserializer, MapAccess, SeqAccess, Visitor};

use crate::resolution::Resolution;

/// The fields of one `package.json`, under esbuild's rules for a manifest.
pub(crate) struct Package(Vec<(String, Json)>);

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
    /// Read a manifest, or nothing for bytes that are not JSON. A value that is no object has
    /// no fields.
    pub(crate) fn parse(bytes: &[u8]) -> Option<Self> {
        let text = str::from_utf8(bytes).ok()?.trim_start_matches('\u{feff}');
        Some(match serde_json::from_str(text).ok()? {
            Json::Map(entries) => Self(entries),
            _ => Self(Vec::new()),
        })
    }

    pub(crate) fn name(&self) -> Option<&str> {
        self.text("name")
    }

    /// The root files that the main fields name, in the order of the lookup.
    pub(crate) fn mains(&self, settings: &Resolution) -> Vec<&str> {
        let fields = if settings.main_fields.is_empty() {
            vec!["style", "main", "module"]
        } else {
            iter::once("style")
                .chain(settings.main_fields.iter().map(String::as_str))
                .collect()
        };
        fields
            .into_iter()
            .filter_map(|field| self.text(field))
            .collect()
    }

    /// The `exports` field. A `null` counts as absent.
    pub(crate) fn exports(&self) -> Option<&Json> {
        self.field("exports")
            .filter(|exports| !matches!(exports, Json::Null))
    }

    /// The text of a field. An empty text counts as absent.
    fn text(&self, field: &str) -> Option<&str> {
        match self.field(field)? {
            Json::Text(text) if !text.is_empty() => Some(text),
            _ => None,
        }
    }

    /// The first value of a repeated field counts.
    fn field(&self, field: &str) -> Option<&Json> {
        let (_, value) = self.0.iter().find(|(name, _)| name == field)?;
        Some(value)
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
