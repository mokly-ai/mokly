//! Index shared identity and eligibility facts once per projection.

use std::collections::{BTreeMap, BTreeSet};

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::public_detail::EntryDetail;
use mokly_model::public_metadata::ChangeKind;
use mokly_model::review::ReviewState;
use mokly_model::review_affected::ReviewSide;

use crate::comparison_types::{ComparisonResult, DocumentComparison, EntryClassification};
use crate::lookup::{Destination, Lookup, Parent};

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

pub(crate) struct Context<'a> {
    pub(crate) lookup: Lookup<'a>,
    /// Titles of both sides, with the current title of a shared path.
    pub(crate) titles: BTreeMap<&'a str, &'a str>,
    pub(crate) classifications: BTreeMap<EntryKey<'a>, &'a EntryClassification>,
    pub(crate) counterparts: BTreeMap<&'a str, &'a str>,
    paired: BTreeSet<&'a str>,
}

/// Give each classification the side of its pair, which has the same position.
pub(crate) fn classified(
    result: &ComparisonResult,
) -> impl Iterator<Item = (ReviewSide, &EntryClassification)> {
    result.entries.iter().enumerate().map(|(index, entry)| {
        let removed = result
            .pairing
            .entries
            .get(index)
            .is_some_and(|pair| pair.after.is_none());
        (EntryKey::new(removed, &entry.path).side, entry)
    })
}

impl<'a> Context<'a> {
    pub(crate) fn new(result: &'a ComparisonResult) -> Self {
        let before = &result.before.catalogue().model;
        let current = &result.after.catalogue().model;
        let mut paired = BTreeSet::new();
        let mut counterparts = BTreeMap::new();
        for pair in &result.pairing.entries {
            let Some(left) = pair.before.map(|index| &before.entries[index]) else {
                continue;
            };
            let Some(right) = pair.after.map(|index| &current.entries[index]) else {
                continue;
            };
            paired.insert(right.metadata.path.as_str());
            if left.content.kind() == EntryKind::Component
                && right.content.kind() == EntryKind::Component
            {
                counterparts.insert(right.metadata.path.as_str(), left.metadata.path.as_str());
            }
        }
        Self {
            lookup: Lookup::new(
                current,
                Some(before),
                &result.snapshot.removed_entries,
                &result.pairing.moves,
            ),
            titles: before
                .entries
                .iter()
                .chain(&current.entries)
                .map(|entry| (entry.metadata.path.as_str(), entry.metadata.title.as_str()))
                .collect(),
            classifications: classified(result)
                .map(|(side, entry)| {
                    let path = entry.path.as_str();
                    (EntryKey { side, path }, entry)
                })
                .collect(),
            counterparts,
            paired,
        }
    }

    /// The title of a changed component, or its path when no side has an entry there.
    pub(crate) fn title<'b>(&self, path: &'b str) -> &'b str
    where
        'a: 'b,
    {
        self.titles.get(path).copied().unwrap_or(path)
    }

    /// The authored parent path of a variant, on the variant's own side.
    pub(crate) fn variant_of(&self, key: EntryKey<'_>, kind: EntryKind) -> Option<&'a str> {
        self.entry(key, kind)?.variant_of()
    }

    /// The component path that keys the affected rows of an entry: its resolved parent,
    /// or its own path. A parent with no destination keeps its authored base path.
    pub(crate) fn rows_path<'b>(&self, key: EntryKey<'b>, kind: EntryKind) -> &'b str
    where
        'a: 'b,
    {
        let Some(entry) = self.entry(key, kind) else {
            return key.path;
        };
        match self.lookup.parent(entry) {
            Some(Parent::Entry(parent)) => parent.path(),
            Some(Parent::Title(_)) | None => entry.variant_of().unwrap_or(key.path),
        }
    }

    fn entry(&self, key: EntryKey<'_>, kind: EntryKind) -> Option<Destination<'a>> {
        match key.side {
            ReviewSide::Before => self
                .lookup
                .removed(kind, key.path)
                .map(Destination::Removed),
            ReviewSide::After => self
                .lookup
                .entry(key.side, kind, key.path)
                .map(Destination::Current),
        }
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
        viewport: Viewport,
        color_scheme: ColorScheme,
    ) -> Option<&DocumentComparison> {
        let entry = self.classifications.get(&key)?;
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
