//! Check a decoded detail file once and keep it as one read.

use serde::Deserialize;
use serde_json::Value;

use crate::axes::EntryKind;
use crate::detail_fields::{HeadFields, MemberFields};
use crate::detail_member::validate_member;
use crate::detail_placement::{family_paths_valid, holds_own_controls, visual};
use crate::detail_read::DetailFileRead;
use crate::detail_records::RecordTable;
use crate::detail_validation::{invalid, validate_head};
use crate::public_detail_file::EntryDetailV5;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

pub(crate) fn check_placement(value: &Value) -> Result<(), ReadError> {
    if value.get("revision").is_some() == value.get("snapshotId").is_some() {
        return Err(invalid(ContractViolation::DetailFence));
    }
    for entry in value
        .get("entries")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        reject_usage_lists(entry)?;
        if let Some(workspace) = entry.get("workspace") {
            reject_usage_lists(workspace)?;
        }
    }
    Ok(())
}

fn reject_usage_lists(value: &Value) -> Result<(), ReadError> {
    if value.get("usedBy").is_some() || value.get("affected").is_some() {
        return Err(invalid(ContractViolation::UnknownField));
    }
    Ok(())
}

/// Keep an entry's own controls only on a variant of a component family file. Elsewhere the
/// strict reader refuses them as an unknown field, and the lenient reader drops them before
/// decoding, as it drops every additive field.
pub(crate) fn place_own_controls(value: &mut Value, lenient: bool) -> Result<(), ReadError> {
    let kind = value
        .get("kind")
        .and_then(|kind| EntryKind::deserialize(kind).ok());
    let Some(entries) = value.get_mut("entries").and_then(Value::as_array_mut) else {
        return Ok(());
    };
    for (position, entry) in entries.iter_mut().enumerate() {
        if kind.is_some_and(|kind| holds_own_controls(kind, position)) {
            continue;
        }
        if let Some(entry) = entry.as_object_mut()
            && entry.contains_key("controls")
        {
            if !lenient {
                return Err(invalid(ContractViolation::UnknownField));
            }
            entry.remove("controls");
        }
    }
    Ok(())
}

/// Check a decoded file once: its head, each table record, each view position and each entry.
pub(crate) fn read(value: EntryDetailV5) -> Result<DetailFileRead, ReadError> {
    let (mut file, revision, snapshot_id) = match value {
        EntryDetailV5::Current(current) => (current.file, Some(current.revision), None),
        EntryDetailV5::Historical(historical) => {
            (historical.file, None, Some(historical.snapshot_id))
        }
    };
    if !family_paths_valid(
        &file.path,
        file.kind,
        snapshot_id.is_some(),
        file.entries.iter().map(|entry| entry.path.as_str()),
    ) {
        return Err(invalid(ContractViolation::DetailPath));
    }
    let is_visual = visual(file.kind);
    if !is_visual
        && file
            .entries
            .iter()
            .any(|entry| !entry.views.is_empty() || entry.workspace.is_some())
    {
        return Err(invalid(ContractViolation::DetailKind));
    }
    if is_visual != file.prop_schema.is_some()
        || is_visual != file.controls.is_some()
        || is_visual != file.control_order.is_some()
    {
        return Err(invalid(ContractViolation::ControlOrder));
    }
    let settled = file.used_by.is_some();
    if settled != file.affected.is_some()
        || (settled && !is_visual)
        || file
            .entries
            .iter()
            .any(|entry| entry.workspace.is_some() != settled)
    {
        return Err(invalid(ContractViolation::Workspace));
    }
    let validator = validate_head(&HeadFields::of_file(
        &file,
        revision,
        snapshot_id.as_deref(),
    ))?;
    let table = RecordTable::read(std::mem::take(&mut file.records))?;
    for view in file.entries.iter().flat_map(|entry| &entry.views) {
        table.check_view(&view.usage)?;
    }
    let read = DetailFileRead::new(file, revision, snapshot_id, table);
    for entry in read.entries() {
        if entry.own_controls().is_some()
            && !entry
                .member_controls()
                .is_some_and(|member| member.match_order())
        {
            return Err(invalid(ContractViolation::ControlOrder));
        }
        let member = MemberFields::of_entry(read.detail_id(), revision.is_some(), &entry);
        validate_member(
            &member,
            validator.as_ref().filter(|_| entry.owns_head_fields()),
        )?;
    }
    Ok(read)
}
