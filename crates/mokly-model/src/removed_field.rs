//! Authored entry fields that Mokly no longer reads.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::fixed;
use crate::fixed::Fixed;

/// An input field that an entry can still declare, and whose value Mokly ignores.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum RemovedField {
    /// Design reasoning, which the description now holds.
    Rationale,
    /// Document paths and labels, which Details no longer shows.
    RelatedDocs,
}

impl RemovedField {
    /// Every removed field, in warning order.
    pub const ALL: [Self; 2] = [Self::Rationale, Self::RelatedDocs];

    /// Authored key.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Rationale => "rationale",
            Self::RelatedDocs => "relatedDocs",
        }
    }

    /// Text of the build warning.
    pub fn message(self) -> Fixed {
        match self {
            Self::Rationale => {
                fixed!("rationale was removed. Move its text into the description.")
            }
            Self::RelatedDocs => fixed!("relatedDocs was removed. Delete the field."),
        }
    }
}
