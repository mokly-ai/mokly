//! Decode the index fields of `CatalogueEntries`; ignore all other fields.

use serde::Deserialize;
use serde::de::Deserializer;
use serde_json::value::RawValue;

use crate::index_document::Changes;
use crate::index_records::ViewAxes;
use crate::index_values::{ColorScheme, EntryKind};
use crate::json;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Document {
    pub(crate) components: Vec<ViewedRecord>,
    pub(crate) documents: Vec<WholeRecord>,
    pub(crate) pages: Vec<WholeRecord>,
    pub(crate) screens: Vec<ViewedRecord>,
    pub(crate) use_cases: Vec<WholeRecord>,
    pub(crate) removed_entries: Vec<RemovedRecord>,
}

impl Document {
    pub(crate) fn len(&self) -> usize {
        self.components.len()
            + self.documents.len()
            + self.pages.len()
            + self.screens.len()
            + self.use_cases.len()
            + self.removed_entries.len()
    }
}

/// A screen or a component, which names its views.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ViewedRecord {
    pub(crate) path: Box<str>,
    pub(crate) title: Box<str>,
    #[serde(default)]
    pub(crate) previous_path: Option<Box<str>>,
    pub(crate) changes: Changes,
    pub(crate) views: Box<[ViewAxes]>,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) variant_of: Option<Box<str>>,
}

/// A page, a document or a use case, which names no view of its own.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WholeRecord {
    pub(crate) path: Box<str>,
    pub(crate) title: Box<str>,
    #[serde(default)]
    pub(crate) previous_path: Option<Box<str>>,
    pub(crate) changes: Changes,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) variant_of: Option<Box<str>>,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) color_schemes: Option<Box<[ColorScheme]>>,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) steps: Option<Vec<Step>>,
}

#[derive(Deserialize)]
pub(crate) struct RemovedRecord {
    pub(crate) entry: HistoricalRecord,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HistoricalRecord {
    pub(crate) path: Box<str>,
    pub(crate) title: Box<str>,
    pub(crate) changes: Changes,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) kind: Option<EntryKind>,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) variant_of: Option<Box<str>>,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) views: Option<Box<[ViewAxes]>>,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) color_schemes: Option<Box<[ColorScheme]>>,
    #[serde(default, deserialize_with = "optional")]
    pub(crate) steps: Option<Vec<Step>>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Step {
    pub(crate) screen_path: Box<str>,
}

/// The receiver accepts an index whatever these fields hold, so an unknown shape reads as absent.
fn optional<'de, T: Deserialize<'de>, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<T>, D::Error> {
    let value = <&RawValue>::deserialize(deserializer)?;
    Ok(json::decode(value.get().as_bytes()).ok())
}
