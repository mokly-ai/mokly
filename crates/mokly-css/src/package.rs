//! Read `package.json` as esbuild does, at the external JSON boundary.

use std::fmt;
use std::iter;

use serde::Deserialize;
use serde::de::{Deserializer, MapAccess, SeqAccess, Visitor};
use serde_json::value::RawValue;

use crate::resolution::Resolution;

/// The fields of one `package.json`, under esbuild's rules for a manifest. A field stays
/// unread until a lookup asks for it, so an unused field cannot change a result.
pub(crate) struct Package(Vec<(String, Box<RawValue>)>);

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
    /// Read a manifest, or nothing for bytes that are no JSON object.
    pub(crate) fn parse(bytes: &[u8]) -> Option<Self> {
        let text = str::from_utf8(bytes).ok()?.trim_start_matches('\u{feff}');
        serde_json::from_str(text).ok()
    }

    pub(crate) fn name(&self) -> Option<String> {
        self.text("name")
    }

    /// The root files that the main fields name, in the order of the lookup. Each path starts
    /// at the package folder, so empty segments do not count and `./` names the folder.
    pub(crate) fn mains(&self, settings: &Resolution) -> Vec<String> {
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
            .map(|path| {
                let segments = path.split('/').filter(|segment| !segment.is_empty());
                iter::once(".")
                    .chain(segments)
                    .collect::<Vec<_>>()
                    .join("/")
            })
            .collect()
    }

    /// The `exports` field. A `null` counts as absent.
    pub(crate) fn exports(&self) -> Option<Json> {
        self.field("exports")
            .filter(|exports| !matches!(exports, Json::Null))
    }

    /// The text of a field. An empty text counts as absent.
    fn text(&self, field: &str) -> Option<String> {
        match self.field(field)? {
            Json::Text(text) if !text.is_empty() => Some(text),
            _ => None,
        }
    }

    /// The first value of a repeated field counts.
    fn field(&self, field: &str) -> Option<Json> {
        let (_, value) = self.0.iter().find(|(name, _)| name == field)?;
        serde_json::from_str(value.get()).ok()
    }
}

impl<'de> Deserialize<'de> for Package {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_map(PackageVisitor)
    }
}

struct PackageVisitor;

impl<'de> Visitor<'de> for PackageVisitor {
    type Value = Package;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a package manifest")
    }

    fn visit_map<A: MapAccess<'de>>(self, entries: A) -> Result<Package, A::Error> {
        ordered(entries).map(Package)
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

    fn visit_map<A: MapAccess<'de>>(self, entries: A) -> Result<Json, A::Error> {
        ordered(entries).map(Json::Map)
    }
}

/// Keep the order and every repeated key of an object.
fn ordered<'de, A: MapAccess<'de>, V: Deserialize<'de>>(
    mut entries: A,
) -> Result<Vec<(String, V)>, A::Error> {
    let mut map = Vec::new();
    while let Some((Key(key), value)) = entries.next_entry()? {
        map.push((key, value));
    }
    Ok(map)
}

/// A key of an object. JSON allows an escape of half a character, such as `\ud800`, which no
/// `String` holds. Such a key must not reject the manifest, and it names nothing that a
/// stylesheet can request. It ends in a NUL, which the text of a stylesheet cannot hold.
struct Key(String);

impl<'de> Deserialize<'de> for Key {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_bytes(KeyVisitor)
    }
}

struct KeyVisitor;

impl Visitor<'_> for KeyVisitor {
    type Value = Key;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an object key")
    }

    fn visit_bytes<E>(self, bytes: &[u8]) -> Result<Key, E> {
        Ok(Key(match str::from_utf8(bytes) {
            Ok(key) => key.into(),
            Err(_) => String::from_utf8_lossy(bytes).into_owned() + "\0",
        }))
    }
}
