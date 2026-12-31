//! Historical metadata, snapshot identities, the base commit, and generation URL structure.

use std::collections::BTreeSet;

use crate::namespace;
use crate::output::validation::hexadecimal;
use crate::public_index::CatalogueReadModel;
use crate::public_metadata::{CatalogueChanges, ChangeKind, ChangesStatus};
use crate::public_records::RemovedCatalogueRecord;
use crate::public_validation::{detail_id, hash, invalid, metadata, visual};
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;

pub(crate) fn validate(index: &CatalogueReadModel) -> Result<(), ReadError> {
    if index.comparison_url.0.as_deref().is_some_and(|url| {
        !url.strip_prefix(&namespace::viewer("diffs/generations/"))
            .and_then(|tail| tail.strip_suffix('/'))
            .is_some_and(hash)
    }) {
        return Err(invalid(ContractViolation::ComparisonUrl));
    }
    if index.base_commit.is_some() != (index.changes_status == ChangesStatus::Ready)
        || index
            .base_commit
            .as_deref()
            .is_some_and(|commit| !hexadecimal(commit, &[40, 64]))
    {
        return Err(invalid(ContractViolation::BaseCommit));
    }
    let mut paths = BTreeSet::new();
    let mut snapshots = BTreeSet::new();
    for removed in &index.removed_entries {
        let parent = match &removed.entry {
            RemovedCatalogueRecord::Screen(record) => {
                visual(&record.fields.visual)?;
                record.variant_of.as_deref()
            }
            RemovedCatalogueRecord::Component(record) => {
                visual(&record.fields.visual)?;
                record.variant_of.as_deref()
            }
            _ => None,
        };
        let entry = removed.entry.entry();
        metadata(entry)?;
        detail_id(removed.entry.detail_id())?;
        if !matches!(
            entry.changes,
            CatalogueChanges::Ready {
                kind: ChangeKind::Removed,
                ..
            }
        ) {
            return Err(invalid(ContractViolation::RemovedChanges));
        }
        if entry.previous_path.is_some() {
            return Err(invalid(ContractViolation::RemovedPreviousPath));
        }
        if !paths.insert(entry.path.to_ascii_lowercase()) {
            return Err(invalid(ContractViolation::DuplicateRemovedPath));
        }
        if parent.is_some() != removed.parent_title.is_some()
            || removed
                .parent_title
                .as_ref()
                .is_some_and(|title| title.trim().is_empty())
        {
            return Err(invalid(ContractViolation::RemovedParentTitle));
        }
        if let Some(parent) = parent
            && !entry
                .path
                .strip_prefix(parent)
                .and_then(|suffix| suffix.strip_prefix('/'))
                .is_some_and(|slug| !slug.is_empty() && !slug.contains('/'))
        {
            return Err(invalid(ContractViolation::RemovedVariant));
        }
        if let Some(snapshot) = &removed.snapshot_id {
            if !hash(snapshot) || !snapshots.insert(snapshot) {
                return Err(invalid(ContractViolation::Snapshot));
            }
        } else if index.comparison_url.0.is_some() {
            return Err(invalid(ContractViolation::MissingSnapshot));
        }
    }
    Ok(())
}

pub(crate) fn check_live_placement(value: &serde_json::Value) -> Result<(), ReadError> {
    if value
        .get("removedEntries")
        .and_then(serde_json::Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|record| record["entry"]["views"].as_array())
        .flatten()
        .any(|view| view.get("live").is_some())
    {
        return Err(invalid(ContractViolation::UnknownField));
    }
    Ok(())
}
