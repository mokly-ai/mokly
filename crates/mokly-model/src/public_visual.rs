//! Current visual records distinguish file owners from members of their families.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::public_index::True;
use crate::public_metadata::{CatalogueEntry, ComparisonSelection};
use crate::public_records::{CatalogueStory, CatalogueVisual};

/// An uninhabited marker for fields that a record cannot hold.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub enum Absent {}

/// Literal screen record discriminant.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub enum CatalogueScreenKind {
    /// The screen kind.
    #[serde(rename = "screen")]
    Value,
}

/// Fields shared by all screen records.
pub type CatalogueScreenFields<L = True> = ScreenFields<L>;

/// Screen fields for the record's marker type.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "CatalogueScreenFields")]
pub struct ScreenFields<L> {
    /// Literal entry kind.
    pub kind: CatalogueScreenKind,
    /// Common entry metadata.
    #[serde(flatten)]
    pub entry: CatalogueEntry,
    /// View axes and comparison states.
    #[serde(flatten)]
    pub visual: CatalogueVisual<L>,
    /// Address-bar label.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub address: Option<String>,
    /// Reciprocal use-case membership.
    pub use_case_paths: Vec<String>,
}

impl CatalogueScreenFields {
    /// Keep the base fields and axes without a current live marker.
    pub fn historical(self) -> CatalogueScreenFields<Absent> {
        let Self {
            kind,
            entry,
            visual,
            address,
            use_case_paths,
        } = self;
        CatalogueScreenFields {
            kind,
            entry,
            visual: visual.historical(),
            address,
            use_case_paths,
        }
    }
}

/// Current screen that owns a detail file.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueScreenParent {
    /// Shared screen fields.
    #[serde(flatten)]
    pub fields: CatalogueScreenFields,
    /// Content id of the family detail file.
    pub detail_id: String,
    /// Absent on a current screen parent.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "never")]
    pub variant_of: Option<Absent>,
}

/// Current screen variant that reads its parent's detail file.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueScreenVariant {
    /// Shared screen fields.
    #[serde(flatten)]
    pub fields: CatalogueScreenFields,
    /// Parent screen path.
    pub variant_of: String,
    /// Absent on a current screen variant.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "never")]
    pub detail_id: Option<Absent>,
}

/// Current screen parent or variant.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(untagged)]
pub enum CatalogueScreen {
    /// File owner.
    Parent(CatalogueScreenParent),
    /// Member that shares the parent's file.
    Variant(CatalogueScreenVariant),
}

impl CatalogueScreen {
    /// Borrow the shared screen fields.
    pub fn fields(&self) -> &CatalogueScreenFields {
        match self {
            Self::Parent(parent) => &parent.fields,
            Self::Variant(variant) => &variant.fields,
        }
    }

    /// Mutably borrow the shared screen fields.
    pub fn fields_mut(&mut self) -> &mut CatalogueScreenFields {
        match self {
            Self::Parent(parent) => &mut parent.fields,
            Self::Variant(variant) => &mut variant.fields,
        }
    }

    /// Return the parent path of a variant.
    pub fn variant_of(&self) -> Option<&str> {
        match self {
            Self::Parent(_) => None,
            Self::Variant(variant) => Some(&variant.variant_of),
        }
    }

    /// Return the ID on a screen parent.
    pub fn detail_id(&self) -> Option<&str> {
        match self {
            Self::Parent(parent) => Some(&parent.detail_id),
            Self::Variant(_) => None,
        }
    }
}

/// Literal component record discriminant.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub enum CatalogueComponentKind {
    /// The component kind.
    #[serde(rename = "component")]
    Value,
}

/// Fields shared by all component records.
pub type CatalogueComponentFields<L = True> = ComponentFields<L>;

/// Component fields for the record's marker type.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "CatalogueComponentFields")]
pub struct ComponentFields<L> {
    /// Literal entry kind.
    pub kind: CatalogueComponentKind,
    /// Common entry metadata.
    #[serde(flatten)]
    pub entry: CatalogueEntry,
    /// View axes and comparison states.
    #[serde(flatten)]
    pub visual: CatalogueVisual<L>,
    /// Declared slot names.
    pub slots: Vec<String>,
    /// Supplied slot names; empty on a parent.
    pub supplied_slots: Vec<String>,
    /// The story shown on this page, for entries from stories files.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub story: Option<CatalogueStory>,
    /// Component comparison eligibility.
    pub comparison: ComparisonSelection,
}

impl CatalogueComponentFields {
    /// Keep the base fields and axes without a current live marker.
    pub fn historical(self) -> CatalogueComponentFields<Absent> {
        let Self {
            kind,
            entry,
            visual,
            slots,
            supplied_slots,
            story,
            comparison,
        } = self;
        CatalogueComponentFields {
            kind,
            entry,
            visual: visual.historical(),
            slots,
            supplied_slots,
            story,
            comparison,
        }
    }
}

/// Current component that owns a detail file.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueComponentParent {
    /// Shared component fields.
    #[serde(flatten)]
    pub fields: CatalogueComponentFields,
    /// Content id of the family detail file.
    pub detail_id: String,
    /// Absent on a current component parent.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "never")]
    pub variant_of: Option<Absent>,
}

/// Current component variant that reads its parent's detail file.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct CatalogueComponentVariant {
    /// Shared component fields.
    #[serde(flatten)]
    pub fields: CatalogueComponentFields,
    /// Parent component path.
    pub variant_of: String,
    /// Absent on a current component variant.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional, type = "never")]
    pub detail_id: Option<Absent>,
}

/// Current component parent or variant.
#[derive(Clone, Debug, Serialize, TS)]
#[serde(untagged)]
pub enum CatalogueComponent {
    /// File owner.
    Parent(CatalogueComponentParent),
    /// Member that shares the parent's file.
    Variant(CatalogueComponentVariant),
}

impl CatalogueComponent {
    /// Borrow the shared component fields.
    pub fn fields(&self) -> &CatalogueComponentFields {
        match self {
            Self::Parent(parent) => &parent.fields,
            Self::Variant(variant) => &variant.fields,
        }
    }

    /// Mutably borrow the shared component fields.
    pub fn fields_mut(&mut self) -> &mut CatalogueComponentFields {
        match self {
            Self::Parent(parent) => &mut parent.fields,
            Self::Variant(variant) => &mut variant.fields,
        }
    }

    /// Return the parent path of a variant.
    pub fn variant_of(&self) -> Option<&str> {
        match self {
            Self::Parent(_) => None,
            Self::Variant(variant) => Some(&variant.variant_of),
        }
    }

    /// Return the ID on a component parent.
    pub fn detail_id(&self) -> Option<&str> {
        match self {
            Self::Parent(parent) => Some(&parent.detail_id),
            Self::Variant(_) => None,
        }
    }
}
