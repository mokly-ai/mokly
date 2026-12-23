//! Typed catalogue states and the view axes shared with the cloud API.

use serde::{Deserialize, Serialize};
#[cfg(feature = "openapi")]
use utoipa::ToSchema;

/// Responsive document axis.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub enum Viewport {
    /// Mobile document.
    Mobile,
    /// Desktop document.
    Desktop,
}

impl Viewport {
    /// Name used in view routes.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Mobile => "mobile",
            Self::Desktop => "desktop",
        }
    }
}

/// Effective document colour scheme.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "openapi", derive(ToSchema))]
pub enum ColorScheme {
    /// Light rendering.
    Light,
    /// Dark rendering.
    Dark,
}

/// Availability of an index's Changes result.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ChangesStatus {
    /// The producer is preparing a comparison.
    Preparing,
    /// The producer has queued a comparison.
    Pending,
    /// The comparison is complete.
    Ready,
    /// The comparison could not be produced.
    Unavailable,
    /// The producer disabled comparison.
    Disabled,
}

/// Kind of a record in the catalogue index.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum EntryKind {
    /// An application screen.
    Screen,
    /// An isolated component.
    Component,
    /// A static page.
    Page,
    /// A rendered Markdown document.
    Document,
    /// A series of screen steps.
    UseCase,
}

/// Classification of a counted index record.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ChangeKind {
    /// An added entry.
    Added,
    /// An edited entry.
    Changed,
    /// A removed entry.
    Removed,
    /// An entry with no material edit, including a pure move.
    Unmodified,
}

impl ChangeKind {
    /// Bucket used by the Changes count, including pure moves as changed.
    pub fn bucket(self) -> ChangeBucket {
        match self {
            Self::Added => ChangeBucket::Added,
            Self::Removed => ChangeBucket::Removed,
            Self::Changed | Self::Unmodified => ChangeBucket::Changed,
        }
    }
}

/// The bucket of an included record in the Changes count.
#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ChangeBucket {
    /// An addition.
    Added,
    /// An edit or an included unmodified record.
    Changed,
    /// A removal.
    Removed,
}
