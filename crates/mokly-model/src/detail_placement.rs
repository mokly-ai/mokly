//! Shared placement rules for detail heads and decoded family members.

use std::collections::BTreeSet;

use crate::axes::EntryKind;
use crate::paths::is_entry_path;
use crate::public_detail::EntryDetail;
use crate::public_validation::variant_path;

pub(crate) fn visual(kind: EntryKind) -> bool {
    matches!(kind, EntryKind::Screen | EntryKind::Component)
}

pub(crate) fn owns_head_fields(kind: EntryKind, position: usize) -> bool {
    visual(kind) && (kind == EntryKind::Screen || position == 0)
}

/// Whether the member at `position` may hold its own controls: a variant of a component
/// family file. A historical file holds only its one entry, at position 0.
pub(crate) fn holds_own_controls(kind: EntryKind, position: usize) -> bool {
    kind == EntryKind::Component && position > 0
}

/// Whether an in-memory member holds the schema fields that its position gives it. A member
/// that owns the head fields holds a copy of each, equal to the parent's. Every other member
/// holds no schema and no control order, and only a component variant holds controls, its own.
pub(crate) fn schema_fields_placed(
    parent: &EntryDetail,
    member: &EntryDetail,
    kind: EntryKind,
    position: usize,
) -> bool {
    if owns_head_fields(kind, position) {
        member.prop_schema.is_some()
            && member.controls.is_some()
            && member.control_order.is_some()
            && member.prop_schema == parent.prop_schema
            && member.controls == parent.controls
            && member.control_order == parent.control_order
    } else {
        member.prop_schema.is_none()
            && member.control_order.is_none()
            && (member.controls.is_none() || holds_own_controls(kind, position))
    }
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
