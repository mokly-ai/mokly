//! Track lost client events until the relay reports the affected projects.

use std::collections::BTreeSet;
use std::mem;
use std::sync::{Mutex, PoisonError};

use mkc_domain::ids::ProjectId;
use mkc_live_interface::relay::{ReplicaId, TickBatch};

/// The sender and project of a relay gap mark.
pub(super) type ProjectGap = (ReplicaId, ProjectId);

/// Marks from the publisher and sender that still need a successful send.
#[derive(Default)]
pub(super) struct PendingGaps(Mutex<BTreeSet<ProjectGap>>);

impl PendingGaps {
    /// Record each project once per sender.
    pub(super) fn extend(&self, gaps: impl IntoIterator<Item = ProjectGap>) {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .extend(gaps);
    }

    /// Take the marks for one send. New drops can still record their marks.
    pub(super) fn take(&self) -> BTreeSet<ProjectGap> {
        mem::take(&mut *self.0.lock().unwrap_or_else(PoisonError::into_inner))
    }
}

/// List the projects that have events in the tick.
pub(super) fn tick_projects(batch: &TickBatch) -> impl Iterator<Item = ProjectGap> + '_ {
    batch
        .projects
        .iter()
        .filter_map(|(&project, events)| (!events.is_empty()).then_some((batch.replica, project)))
}
