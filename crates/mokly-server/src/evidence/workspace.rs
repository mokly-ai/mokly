//! Withdraw unproven workspace lists and restore them from complete usage.

use std::collections::BTreeSet;
use std::sync::Arc;

use crate::snapshot::Snapshot;

use super::Completion;

pub(super) fn usage_ready(snapshot: &Snapshot) -> bool {
    snapshot.completed.len() == snapshot.views.len()
        && snapshot
            .completed
            .values()
            .all(|value| *value == Completion::Ready)
}

pub(super) fn withdraw_workspaces(next: &mut Snapshot, written: &mut BTreeSet<String>) {
    for (path, detail) in &mut next.details {
        if detail.workspace.is_some() {
            Arc::make_mut(detail).workspace = None;
            written.insert(path.clone());
        }
    }
}
