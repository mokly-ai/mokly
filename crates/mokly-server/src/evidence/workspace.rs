//! Withdraw unproven workspace lists and restore them from complete usage.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_compare::projection_workspace::WorkspaceProjection;
use mokly_model::projection_usage;
use mokly_model::public_detail::{EntryDetailV4, Workspace};

use crate::detail_publication::{PublicationKind, equivalent_with};
use crate::revision_file::RevisionFile;
use crate::snapshot::Snapshot;

use super::Completion;

pub(super) type SharedWorkspaces = BTreeMap<String, (Arc<EntryDetailV4>, RevisionFile)>;

pub(super) fn update_workspaces(
    next: &mut Snapshot,
    current: &Snapshot,
    written: &mut BTreeSet<String>,
    probe_update: bool,
) -> SharedWorkspaces {
    let ready = next.completed.len() == next.views.len()
        && next
            .completed
            .values()
            .all(|value| *value == Completion::Ready);
    let mut shared = BTreeMap::new();
    if !ready {
        if probe_update {
            for (path, detail) in &mut next.details {
                if detail.workspace.is_some() {
                    Arc::make_mut(detail).workspace = None;
                    written.insert(path.clone());
                }
            }
        }
        return shared;
    }
    if next.changes.is_some() && !probe_update {
        return shared;
    }
    let changes = next.changes.clone();
    let projection = changes
        .as_ref()
        .map(|changes| WorkspaceProjection::new(&changes.result));
    let details = next
        .details
        .iter()
        .map(|(path, detail)| (path.clone(), detail.as_ref()))
        .collect();
    for (path, workspace) in projection_usage::workspaces(&details, &next.index) {
        let workspace = if let Some(projection) = &projection
            && let Some(detail) = next.details.get(&path)
        {
            comparison_workspace(projection, &path, detail, workspace)
        } else {
            workspace
        };
        if let Some(record) = write_workspace(next, current, &path, workspace) {
            shared.insert(path.clone(), record);
        }
        written.insert(path);
    }
    shared
}

fn comparison_workspace(
    projection: &WorkspaceProjection<'_>,
    path: &str,
    detail: &EntryDetailV4,
    usage: Workspace,
) -> Workspace {
    match projection.workspace(path, detail, Some(usage.clone())) {
        Ok(workspace) => workspace.unwrap_or(usage),
        Err(error) => {
            tracing::warn!(%error, path, "could not restore comparison workspace");
            usage
        }
    }
}

/// Write a settled workspace, and copy the detail only when the value changes.
/// A detail that still holds its origin's value instead returns the usage record of its path
/// when that record equals the detail with this workspace.
fn write_workspace(
    next: &mut Snapshot,
    current: &Snapshot,
    path: &str,
    workspace: Workspace,
) -> Option<(Arc<EntryDetailV4>, RevisionFile)> {
    let detail = next.details.get_mut(path)?;
    if detail.workspace.as_ref() == Some(&workspace) {
        return None;
    }
    let origin = current
        .details
        .get(path)
        .is_some_and(|previous| Arc::ptr_eq(previous, detail));
    if origin
        && let Some((record, file)) = next
            .recent_details
            .record(&detail.entry.path, PublicationKind::Usage)
        && equivalent_with(detail, Some(&workspace), record)
    {
        return Some((record.clone(), file.clone()));
    }
    Arc::make_mut(detail).workspace = Some(workspace);
    None
}
