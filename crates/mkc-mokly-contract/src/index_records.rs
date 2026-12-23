//! Read-only projections of validated index records for publication consumers.

use serde::{Deserialize, Serialize};

use crate::index_values::{ChangeKind, ColorScheme, EntryKind, Viewport};

/// Axes of one current screen view, in the index's order.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ViewAxes {
    /// Responsive document axis.
    pub viewport: Viewport,
    /// Effective colour scheme.
    pub color_scheme: ColorScheme,
}

/// A current screen or screen variant, with no historical or component views.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Screen {
    /// Authored-case current entry path.
    pub path: String,
    /// Unchanged producer title.
    pub title: String,
    /// Available current views, in index order.
    pub views: Vec<ViewAxes>,
}

/// A current or removed entry in the published catalogue.
#[derive(Debug, PartialEq, Eq)]
pub struct Entry {
    /// Authored-case entry path.
    pub path: String,
    /// Unchanged producer title.
    pub title: String,
    /// Kind of catalogue entry, including for a removed record.
    pub kind: EntryKind,
    /// Parent entry path for a variant.
    pub variant_of: Option<String>,
    /// Current record's paired base path for a move.
    pub previous_path: Option<String>,
    /// Responsive views for a screen or component.
    pub views: Vec<ViewAxes>,
    /// Available schemes for a document.
    pub color_schemes: Vec<ColorScheme>,
    /// Ordered screen paths of a use case.
    pub steps: Vec<String>,
    /// Whether the entry is present only in the base.
    pub removed: bool,
    /// Producer kind, when the entry contributes to the Changes count.
    pub counted_kind: Option<ChangeKind>,
}

/// One ready, included record in the check's canonical entry order.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CountedRecord {
    /// Current entry path, or the base path of a removed record.
    pub path: String,
    /// Unchanged producer title for check links.
    pub title: String,
    /// Bucket classification supplied by Changes.
    pub kind: ChangeKind,
    /// Producer-paired base path on a current record; absent on removed records.
    pub previous_path: Option<String>,
}

/// Changes buckets and the moved subset, each record counted once.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct ChangesCount {
    /// Edited and included unmodified entries.
    pub changed: u64,
    /// Added entries.
    pub added: u64,
    /// Removed entries.
    pub removed: u64,
    /// Counted current entries with a previous path; part of the total.
    pub moved: u64,
}

impl ChangesCount {
    /// Number of counted records; moved entries are already in a bucket.
    pub fn total(self) -> u64 {
        self.changed + self.added + self.removed
    }
}
