//! Index the classifications of one result by the side and path of their entries.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_metadata::ChangeKind;
use mokly_model::review::ReviewState;
use mokly_model::review_affected::ReviewSide;

use crate::comparison_types::{ComparisonResult, DocumentComparison, EntryClassification};

/// One published entry: a removed entry of the base side, or a current entry.
/// An entry of each side can have the same path.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd)]
pub(crate) struct EntryKey<'a> {
    pub(crate) side: ReviewSide,
    pub(crate) path: &'a str,
}

impl<'a> EntryKey<'a> {
    pub(crate) fn new(removed: bool, path: &'a str) -> Self {
        Self {
            side: if removed {
                ReviewSide::Before
            } else {
                ReviewSide::After
            },
            path,
        }
    }

    /// Only the detail of a removed entry names a snapshot.
    pub(crate) fn of(path: &'a str, detail: &EntryDetail) -> Self {
        Self::new(detail.entry.snapshot_id.is_some(), path)
    }
}

/// Give each classification the side of its pair, which has the same position.
pub(crate) fn classifications(
    result: &ComparisonResult,
) -> BTreeMap<EntryKey<'_>, &EntryClassification> {
    result
        .entries
        .iter()
        .enumerate()
        .map(|(index, entry)| {
            let removed = result
                .pairing
                .entries
                .get(index)
                .is_some_and(|pair| pair.after.is_none());
            (EntryKey::new(removed, &entry.path), entry)
        })
        .collect()
}

/// The classifications of both sides, and the current entries with a base entry.
pub(crate) struct Changes<'a> {
    entries: BTreeMap<EntryKey<'a>, &'a EntryClassification>,
    paired: BTreeSet<&'a str>,
}

impl<'a> Changes<'a> {
    pub(crate) fn new(result: &'a ComparisonResult) -> Self {
        let current = &result.after.catalogue().model;
        Self {
            entries: classifications(result),
            paired: result
                .pairing
                .entries
                .iter()
                .filter(|pair| pair.before.is_some())
                .filter_map(|pair| pair.after)
                .map(|index| current.entries[index].metadata.path.as_str())
                .collect(),
        }
    }

    pub(crate) fn get(
        &self,
        key: EntryKey<'_>,
        kind: EntryKind,
    ) -> Option<&'a EntryClassification> {
        self.entries
            .get(&key)
            .copied()
            .filter(|entry| entry.kind == kind)
    }

    pub(crate) fn kind(&self, side: ReviewSide, entry: &EntryClassification) -> ChangeKind {
        if entry.included
            && !entry.reasons.is_empty()
            && matches!(
                entry.state,
                ReviewState::Unchanged | ReviewState::IgnoredOnly
            )
        {
            ChangeKind::Changed
        } else {
            self.comparison_kind(side, entry)
        }
    }

    pub(crate) fn comparison_kind(
        &self,
        side: ReviewSide,
        entry: &EntryClassification,
    ) -> ChangeKind {
        if side == ReviewSide::After
            && (entry.state == ReviewState::Removed
                || (entry.state == ReviewState::Added && self.paired.contains(entry.path.as_str())))
        {
            ChangeKind::Changed
        } else {
            Self::view_kind(entry.state)
        }
    }

    pub(crate) fn eligible(&self, side: ReviewSide, entry: &EntryClassification) -> bool {
        Self::can_compare(side, entry.kind)
            && entry.documents.iter().any(|document| {
                let kind = Self::view_kind(document.state);
                (kind != ChangeKind::Removed || side == ReviewSide::Before)
                    && kind.view_comparison_eligible(entry.kind, document.key.viewport)
            })
    }

    pub(crate) fn can_compare(side: ReviewSide, kind: EntryKind) -> bool {
        kind == EntryKind::Component || (kind == EntryKind::Screen && side == ReviewSide::After)
    }

    /// Find the view an Affected link opens, including the viewer's Light fallback.
    pub(crate) fn shown_view(
        &self,
        key: EntryKey<'_>,
        kind: EntryKind,
        viewport: Viewport,
        color_scheme: ColorScheme,
    ) -> Option<&DocumentComparison> {
        let entry = self.get(key, kind)?;
        let find = |scheme| {
            entry.documents.iter().find(|document| {
                document.key.viewport == Some(viewport)
                    && document.key.color_scheme == scheme
                    && (key.side == ReviewSide::Before || document.state != ReviewState::Removed)
            })
        };
        find(color_scheme).or_else(|| find(ColorScheme::Light))
    }

    pub(crate) fn view_kind(state: ReviewState) -> ChangeKind {
        match state {
            ReviewState::Added => ChangeKind::Added,
            ReviewState::Removed => ChangeKind::Removed,
            ReviewState::Changed => ChangeKind::Changed,
            ReviewState::Unchanged | ReviewState::IgnoredOnly => ChangeKind::Unmodified,
        }
    }
}
