//! Settled current comparison evidence and workspace projection.

use std::collections::BTreeMap;
use std::mem;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, MutexGuard};

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::projection_detail;
use mokly_compare::projection_workspace::WorkspaceProjection;
use mokly_graph::workers::ComparisonTask;
use mokly_model::public_detail::{EntryDetailV4, Workspace};

use crate::comparison_files::compare;
use crate::error::{Error, InternalError, Result};
use crate::transaction::Cancellation;

/// Apply the comparison evidence, then project the workspace of every detail.
///
/// Each detail's projection is one indexed task on the current side's render
/// workers, so the base views that different details read render at the same
/// time. The results apply in path order, and the earliest failed path returns
/// its error. A projection that has not started skips after an earlier path
/// failed or the command was cancelled.
pub(crate) fn current(
    details: &mut BTreeMap<String, EntryDetailV4>,
    result: &ComparisonResult,
    cancellation: &dyn Cancellation,
) -> Result<()> {
    project(
        details,
        result,
        WorkspaceProjection::new(result),
        cancellation,
    )
}

pub(crate) fn project(
    details: &mut BTreeMap<String, EntryDetailV4>,
    result: &ComparisonResult,
    projection: WorkspaceProjection<'_>,
    cancellation: &dyn Cancellation,
) -> Result<()> {
    projection_detail::apply_evidence(details, result);
    let slots: Vec<_> = details
        .values_mut()
        .map(|detail| Slot(Mutex::new(State::Waiting(detail.workspace.take()))))
        .collect();
    {
        let projections = Projections {
            projection,
            details: details.iter().collect(),
            slots: &slots,
            failed: AtomicUsize::new(usize::MAX),
            cancellation,
        };
        result
            .after
            .schedule_comparison_tasks(slots.len(), &projections);
    }
    for (detail, slot) in details.values_mut().zip(slots) {
        detail.workspace = match slot.into_state() {
            State::Projected(outcome) => compare(outcome)?,
            State::Cancelled => return Err(Error::Cancelled),
            State::Waiting(_) => return Err(InternalError::IncompleteProjections.into()),
        };
    }
    Ok(())
}

/// Worker side: each task projects one detail and owns only that detail's slot.
struct Projections<'a> {
    projection: WorkspaceProjection<'a>,
    details: Vec<(&'a String, &'a EntryDetailV4)>,
    slots: &'a [Slot],
    failed: AtomicUsize,
    cancellation: &'a dyn Cancellation,
}

impl ComparisonTask for Projections<'_> {
    fn run(&self, index: usize) {
        if index > self.failed.load(Ordering::Relaxed) {
            return;
        }
        let (Some((path, detail)), Some(slot)) = (self.details.get(index), self.slots.get(index))
        else {
            return;
        };
        if self.cancellation.requested() {
            *slot.lock() = State::Cancelled;
            return;
        }
        let State::Waiting(workspace) = mem::replace(&mut *slot.lock(), State::Waiting(None))
        else {
            return;
        };
        let outcome = self.projection.workspace(path, detail, workspace);
        if outcome.is_err() {
            self.failed.fetch_min(index, Ordering::Relaxed);
        }
        *slot.lock() = State::Projected(outcome);
    }
}

/// One detail's workspace before its projection, then the outcome.
struct Slot(Mutex<State>);

impl Slot {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
    }

    fn into_state(self) -> State {
        self.0
            .into_inner()
            .unwrap_or_else(|error| error.into_inner())
    }
}

enum State {
    /// The workspace that the detail held before its projection.
    Waiting(Option<Workspace>),
    /// The projected workspace, or the error of the projection.
    Projected(mokly_compare::error::Result<Option<Workspace>>),
    /// The command was cancelled before this projection started.
    Cancelled,
}

#[cfg(test)]
#[path = "_tests_/comparison_details_tests.rs"]
mod comparison_details_tests;

#[cfg(test)]
#[path = "_tests_/comparison_details_support.rs"]
mod comparison_details_support;

#[cfg(test)]
#[path = "_tests_/comparison_details_bases.rs"]
mod comparison_details_bases;
