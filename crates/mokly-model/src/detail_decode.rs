//! Expand a detail file into validated per-entry values.

use serde_json::Value;

use crate::detail_placement::{family_paths_valid, owns_head_fields, visual};
use crate::detail_validation::{invalid, validate_head, validate_member};
use crate::public_detail::{DetailEntry, DetailView, EntryDetail, Workspace};
use crate::public_detail_file::{DetailFileUsage, DetailFileView, DetailRecords, EntryDetailV5};
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage::CatalogueUsage;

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

pub(crate) fn entries(value: EntryDetailV5) -> Result<Vec<EntryDetail>, ReadError> {
    let (file, revision, snapshot_id) = match value {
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
    let mut validator = None;
    file.entries
        .into_iter()
        .enumerate()
        .map(|(position, entry)| {
            let owns_fields = owns_head_fields(file.kind, position);
            let views = entry
                .views
                .into_iter()
                .map(|view| decode_view(view, &file.records))
                .collect::<Result<_, _>>()?;
            let detail = EntryDetail {
                schema_version: file.schema_version,
                identity: file.identity.clone(),
                detail_id: file.detail_id.clone(),
                revision,
                entry: DetailEntry {
                    path: entry.path,
                    kind: file.kind,
                    snapshot_id: snapshot_id.clone(),
                },
                details: entry.details,
                reasons: entry.reasons,
                before: entry.before,
                views,
                props: entry.props,
                prop_schema: file.prop_schema.as_ref().filter(|_| owns_fields).cloned(),
                controls: file.controls.as_ref().filter(|_| owns_fields).cloned(),
                control_order: file.control_order.as_ref().filter(|_| owns_fields).cloned(),
                document_key: entry.document_key,
                document_keys: entry.document_keys,
                resource_evidence: entry.resource_evidence,
                workspace: entry.workspace.map(|workspace| Workspace {
                    comparison_eligible: workspace.comparison_eligible,
                    used_by: file.used_by.as_ref().filter(|_| owns_fields).cloned(),
                    affected: file.affected.as_ref().filter(|_| owns_fields).cloned(),
                    related_components: workspace.related_components,
                    input_changes: workspace.input_changes,
                }),
            };
            if position == 0 {
                validator = validate_head(&detail)?;
            }
            validate_member(&detail, validator.as_ref().filter(|_| owns_fields))?;
            Ok(detail)
        })
        .collect()
}

fn decode_view(view: DetailFileView, table: &DetailRecords) -> Result<DetailView, ReadError> {
    let usage = match view.usage {
        DetailFileUsage::Pending => CatalogueUsage::Pending,
        DetailFileUsage::Unavailable => CatalogueUsage::Unavailable,
        DetailFileUsage::Ready {
            instances,
            slots,
            ranges,
        } => CatalogueUsage::Ready {
            instances: lookup(&table.instances, instances)?,
            slots: lookup(&table.slots, slots)?,
            ranges: lookup(&table.ranges, ranges)?,
        },
    };
    Ok(DetailView {
        viewport: view.viewport,
        color_scheme: view.color_scheme,
        document_key: view.document_key,
        usage,
        state: view.state,
        ignored_ids: view.ignored_ids,
        resource_evidence: view.resource_evidence,
        same_document: view.same_document,
    })
}

fn lookup<T: Clone>(table: &[T], positions: Vec<usize>) -> Result<Vec<T>, ReadError> {
    positions
        .into_iter()
        .map(|position| {
            table
                .get(position)
                .cloned()
                .ok_or_else(|| invalid(ContractViolation::UsageReference))
        })
        .collect()
}
