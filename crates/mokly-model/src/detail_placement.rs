//! Shared placement rules for detail heads and decoded family members.

use std::collections::BTreeSet;

use crate::axes::EntryKind;
use crate::paths::is_entry_path;
use crate::public_validation::variant_path;

pub(crate) fn visual(kind: EntryKind) -> bool {
    matches!(kind, EntryKind::Screen | EntryKind::Component)
}

pub(crate) fn owns_head_fields(kind: EntryKind, position: usize) -> bool {
    visual(kind) && (kind == EntryKind::Screen || position == 0)
}

pub(crate) fn family_paths_valid<'a>(
    path: &str,
    kind: EntryKind,
    historical: bool,
    mut paths: impl Iterator<Item = &'a str>,
) -> bool {
    if !is_entry_path(path) || paths.next() != Some(path) {
        return false;
    }
    if historical || !visual(kind) {
        return paths.next().is_none();
    }
    let mut seen = BTreeSet::new();
    paths.all(|member| {
        is_entry_path(member)
            && variant_path(member, path)
            && seen.insert(member.to_ascii_lowercase())
    })
}
