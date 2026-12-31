//! Removed entries each own their historical detail file.

use serde::Serialize;
use ts_rs::TS;

use crate::public_metadata::CatalogueEntry;
use crate::public_records::{CatalogueDocument, CataloguePage, CatalogueUseCase};
use crate::public_visual::{Absent, CatalogueComponentFields, CatalogueScreenFields};

/// Removed screen, including a former variant.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RemovedCatalogueScreen {
    /// Shared screen fields.
    #[serde(flatten)]
    pub fields: CatalogueScreenFields<Absent>,
    /// Content id of the historical detail file.
    pub detail_id: String,
    /// Base parent path, when this was a variant.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub variant_of: Option<String>,
}

/// Removed component, including a former variant.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RemovedCatalogueComponent {
    /// Shared component fields.
    #[serde(flatten)]
    pub fields: CatalogueComponentFields<Absent>,
    /// Content id of the historical detail file.
    pub detail_id: String,
    /// Base parent path, when this was a variant.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub variant_of: Option<String>,
}

/// Every removed entry kind.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(untagged)]
pub enum RemovedCatalogueRecord {
    /// Screen, including a former screen variant.
    Screen(RemovedCatalogueScreen),
    /// Component, including a former component variant.
    Component(RemovedCatalogueComponent),
    /// Authored HTML page.
    Page(CataloguePage),
    /// Markdown document.
    Document(CatalogueDocument),
    /// Ordered journey.
    UseCase(CatalogueUseCase),
}

impl RemovedCatalogueRecord {
    /// Return the shared entry metadata.
    pub fn entry(&self) -> &CatalogueEntry {
        match self {
            Self::Screen(record) => &record.fields.entry,
            Self::Component(record) => &record.fields.entry,
            Self::Page(record) => &record.entry,
            Self::Document(record) => &record.entry,
            Self::UseCase(record) => &record.entry,
        }
    }

    /// Return the removed entry path.
    pub fn path(&self) -> &str {
        &self.entry().path
    }

    /// Return the historical detail content id.
    pub fn detail_id(&self) -> &str {
        match self {
            Self::Screen(record) => &record.detail_id,
            Self::Component(record) => &record.detail_id,
            Self::Page(record) => &record.detail_id,
            Self::Document(record) => &record.detail_id,
            Self::UseCase(record) => &record.detail_id,
        }
    }

    /// Set the historical detail content id.
    pub fn set_detail_id(&mut self, detail_id: &str) {
        let slot = match self {
            Self::Screen(record) => &mut record.detail_id,
            Self::Component(record) => &mut record.detail_id,
            Self::Page(record) => &mut record.detail_id,
            Self::Document(record) => &mut record.detail_id,
            Self::UseCase(record) => &mut record.detail_id,
        };
        detail_id.clone_into(slot);
    }
}
