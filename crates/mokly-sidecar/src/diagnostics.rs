//! Source-attributed authoring diagnostics returned by describe.

use std::fmt::{self, Display, Formatter};

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use ts_rs::TS;

/// Describe-time authoring failures; each presents as build-invalid.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, Error, TS)]
#[serde(rename_all = "kebab-case")]
pub enum DefinitionCode {
    /// One definition has two exporting modules.
    DuplicateExport,
    /// An entry module exports no definition.
    EmptyModule,
    /// An export contains an array instead of one definition.
    ArrayExport,
    /// A referenced definition has no exported entry.
    UnknownLinkDefinition,
    /// An export has no definition brand.
    InvalidDefinition,
    /// A move names the entry's own path.
    InvalidMovedFrom,
    /// A move names another current entry.
    MovedFromCurrent,
    /// A previous path has two claimants.
    DuplicateMovedFrom,
    /// An input declares an unknown field.
    InvalidField,
    /// A variant declares invalid variant metadata.
    InvalidVariants,
    /// A folder definition is invalid.
    InvalidFolder,
    /// A component schema fails the Rust profile validator.
    ComponentSchema,
    /// A component supplies invalid data props.
    ComponentProps,
    /// A component element declaration is invalid.
    ComponentElement,
    /// A component control declaration is invalid.
    ComponentControls,
    /// A component slot declaration is invalid.
    ComponentSlots,
}

impl DefinitionCode {
    /// The exact kebab-case diagnostic name, as fixed text of a message.
    pub(crate) fn as_fixed(self) -> Fixed {
        match self {
            Self::DuplicateExport => fixed!("duplicate-export"),
            Self::EmptyModule => fixed!("empty-module"),
            Self::ArrayExport => fixed!("array-export"),
            Self::UnknownLinkDefinition => fixed!("unknown-link-definition"),
            Self::InvalidDefinition => fixed!("invalid-definition"),
            Self::InvalidMovedFrom => fixed!("invalid-moved-from"),
            Self::MovedFromCurrent => fixed!("moved-from-current"),
            Self::DuplicateMovedFrom => fixed!("duplicate-moved-from"),
            Self::InvalidField => fixed!("invalid-field"),
            Self::InvalidVariants => fixed!("invalid-variants"),
            Self::InvalidFolder => fixed!("invalid-folder"),
            Self::ComponentSchema => fixed!("component-schema"),
            Self::ComponentProps => fixed!("component-props"),
            Self::ComponentElement => fixed!("component-element"),
            Self::ComponentControls => fixed!("component-controls"),
            Self::ComponentSlots => fixed!("component-slots"),
        }
    }
}

/// Writes [`DefinitionCode::as_fixed`].
impl Display for DefinitionCode {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_fixed().as_str())
    }
}

/// One failure attributed to its module and optional export.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DefinitionDiagnostic {
    /// Exact authoring diagnostic category.
    pub code: DefinitionCode,
    /// Repository-relative source module.
    pub module: String,
    /// Export name when a particular export failed.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub export_name: Option<String>,
    /// Variant whose path the core derives after registering the parent.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub variant_slug: Option<String>,
    /// Safe detail following the owning authoring contract.
    pub message: String,
}
