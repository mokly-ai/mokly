//! Index shared identity and eligibility facts once per projection.

use std::collections::BTreeMap;

use mokly_model::axes::EntryKind;
use mokly_model::review_affected::ReviewSide;

use crate::comparison_types::ComparisonResult;
use crate::lookup::{Destination, Lookup, Parent};
use crate::projection_changes::{Changes, EntryKey};

pub(crate) struct Context<'a> {
    pub(crate) lookup: Lookup<'a>,
    /// Titles of both sides, with the current title of a shared path.
    pub(crate) titles: BTreeMap<&'a str, &'a str>,
    pub(crate) changes: Changes<'a>,
    pub(crate) counterparts: BTreeMap<&'a str, &'a str>,
}

impl<'a> Context<'a> {
    pub(crate) fn new(result: &'a ComparisonResult) -> Self {
        let before = &result.before.catalogue().model;
        let current = &result.after.catalogue().model;
        let mut counterparts = BTreeMap::new();
        for pair in &result.pairing.entries {
            let Some(left) = pair.before.map(|index| &before.entries[index]) else {
                continue;
            };
            let Some(right) = pair.after.map(|index| &current.entries[index]) else {
                continue;
            };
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
            changes: Changes::new(result),
            counterparts,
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
    /// or its own path. Only a component has rows. A parent title names no entry, so a
    /// variant with no eligible parent has none.
    pub(crate) fn rows_path(&self, key: EntryKey<'_>, kind: EntryKind) -> Option<&'a str> {
        if kind != EntryKind::Component {
            return None;
        }
        let entry = self.entry(key, kind)?;
        if entry.variant_of().is_none() {
            return Some(entry.path());
        }
        match self.lookup.parent(entry)? {
            Parent::Entry(parent) => Some(parent.path()),
            Parent::Title(_) => None,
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
}
