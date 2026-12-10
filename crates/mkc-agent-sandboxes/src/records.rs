//! Record writes of the jobs and the passes that lock the workspace row, then the record, in the
//! lock order of [`mkc_store_interface::agent_sandboxes`].

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use mkc_store_interface::agent_sandboxes::{BranchSandbox, BranchSandboxState, SandboxEndCause};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::store::QueryResult;
use crate::turns::SandboxTurns;

/// The identity of a record and of the branch whose current record it is.
#[derive(Clone, Copy, Debug)]
pub(crate) struct RecordKey {
    /// The record ID.
    pub(crate) id: Uuid,
    /// The project of the branch.
    pub(crate) project_id: ProjectId,
    /// The agent branch.
    pub(crate) branch_id: Uuid,
}

/// What a write checks on the locked record before it changes it.
#[derive(Clone, Copy, Debug)]
pub(crate) enum Guard {
    /// The record still has this job: the write of a job.
    Job(Uuid),
    /// The record still runs: the write of a pass.
    Running,
}

impl Guard {
    fn holds(self, record: &BranchSandbox) -> bool {
        match self {
            Self::Job(job) => record.job.is_some_and(|current| current.id == job),
            Self::Running => record.state == BranchSandboxState::Running,
        }
    }
}

/// Lock the workspace row of the record's project, then the current record of its branch.
/// Return the record when it is still the branch's current record and the guard holds.
pub(crate) fn lock(
    queries: &mut dyn Queries,
    key: RecordKey,
    guard: Guard,
) -> QueryResult<Option<BranchSandbox>> {
    let Some(project) = queries.project(key.project_id)? else {
        return Ok(None);
    };
    queries.lock_agent_session_plan(project.organization_id)?;
    Ok(queries
        .lock_agent_branch_sandbox(key.branch_id)?
        .filter(|record| record.id == key.id && guard.holds(record)))
}

/// End a locked record with `cause` and settle its turns before appending `sandbox` events.
/// The store closes its interval and gives it the `destroy` job.
pub(crate) fn end_locked(
    queries: &mut dyn Queries,
    turns: Option<&dyn SandboxTurns>,
    key: RecordKey,
    cause: SandboxEndCause,
    at: DateTime<Utc>,
    destroy_job: Uuid,
) -> QueryResult<bool> {
    if !queries.end_agent_branch_sandbox(key.id, at, cause, destroy_job)? {
        return Ok(false);
    }
    if let Some(turns) = turns {
        turns.sandbox_ended(queries, key.id, key.branch_id, at)?;
    }
    queries.append_agent_sandbox_events(key.branch_id, at, cause)?;
    Ok(true)
}

/// Lock the record and end it with `cause` while the guard holds.
pub(crate) fn end(
    queries: &mut dyn Queries,
    turns: Option<&dyn SandboxTurns>,
    key: RecordKey,
    guard: Guard,
    cause: SandboxEndCause,
    at: DateTime<Utc>,
    destroy_job: Uuid,
) -> QueryResult<bool> {
    if lock(queries, key, guard)?.is_none() {
        return Ok(false);
    }
    end_locked(queries, turns, key, cause, at, destroy_job)
}

#[cfg(test)]
#[path = "_tests_/records_tests.rs"]
mod tests;
