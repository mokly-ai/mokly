//! The branch sandbox of a start or a message, and the reader reports of a branch.
//!
//! A start or a message starts or resumes the sandbox record of its branch in one sandbox step
//! around the route's own write of the message. The step takes its locks in the order that
//! [`mkc_store_interface::agent_sandboxes`] gives. A refusal returns before the transaction
//! commits, so it leaves no write.

use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_domain::ids::UserId;
use mkc_store_interface::agent_sandboxes::{BranchSandboxState, NewBranchSandbox, SandboxResume};
use mkc_store_interface::store::Queries;
use thiserror::Error;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::Reply;

use super::service::ProjectMember;

/// The message that starts or resumes a branch's sandbox.
pub(super) struct SandboxTrigger<'a> {
    /// The caller, whose readable branches a refusal at the limit lists.
    pub(super) reader: UserId,
    /// The session of the message, which becomes the trigger of the record.
    pub(super) session: Uuid,
    /// The time of the message.
    pub(super) at: DateTime<Utc>,
    /// The source of the IDs of new records, jobs and intervals.
    pub(super) runtime: &'a dyn Runtime,
}

/// The branch of a message, as the sandbox step finds it.
pub(super) enum MessageBranch {
    /// A branch that the route's write inserts, so it has no record yet.
    New(Uuid),
    /// A branch that exists before the message, with or without a record that has not ended.
    Existing(Uuid),
}

/// What a message needs of its branch's current record, read under the record's lock.
enum SandboxNeed {
    /// The record starts or runs, so the message changes nothing.
    Unchanged,
    /// The record with this ID is paused, so the message resumes it.
    Resume(Uuid),
    /// The branch has no record that has not ended, so the message inserts a new record.
    /// `restart` is true for a branch that existed before the message: after a loss, or for a
    /// branch that is older than sandbox records.
    Insert { branch: Uuid, restart: bool },
}

/// A record write that the locks of its transaction should have made certain.
#[derive(Debug, Error)]
pub(super) enum LockedRecord {
    /// The branch already had a record that has not ended.
    #[error("[mkc-api/agent_sessions/sandboxes] the branch already has a sandbox record")]
    Present,
    /// The locked paused record did not resume.
    #[error("[mkc-api/agent_sessions/sandboxes] the paused sandbox record did not resume")]
    NotResumed,
    /// A locked unpaused record did not pause.
    #[error("[mkc-api/agent_sessions/sandboxes] the unpaused sandbox record did not pause")]
    NotPaused,
}

impl ProjectMember<'_> {
    /// Run `write`, the route's own write of a message, in the sandbox step of the message's
    /// branch, and return what `write` returns. The step locks the branch's current record and,
    /// when the message must resume or start the branch's sandbox, makes a place for it under
    /// the limit of two. Then `write` stores the message, with its session and its branch when
    /// they are new. Last, the step resumes the paused record or inserts a new one with the
    /// trigger's session. The caller has run its own admission checks and holds the lock of the
    /// workspace row.
    pub(super) fn with_sandbox_step<T>(
        &self,
        queries: &mut dyn Queries,
        trigger: &SandboxTrigger<'_>,
        branch: MessageBranch,
        write: impl FnOnce(&mut dyn Queries) -> Result<T>,
    ) -> Result<T> {
        let need = self.sandbox_need(queries, trigger, branch)?;
        let written = write(queries)?;
        self.meet_sandbox_need(queries, trigger, need)?;
        Ok(written)
    }

    /// Lock the branch's current record. When the message must resume or start the branch's
    /// sandbox, make a place for it under the limit of two.
    fn sandbox_need(
        &self,
        queries: &mut dyn Queries,
        trigger: &SandboxTrigger<'_>,
        branch: MessageBranch,
    ) -> Result<SandboxNeed> {
        let (need, existing) = match branch {
            MessageBranch::New(id) => (
                SandboxNeed::Insert {
                    branch: id,
                    restart: false,
                },
                None,
            ),
            MessageBranch::Existing(id) => (locked_need(queries, id)?, Some(id)),
        };
        if matches!(need, SandboxNeed::Unchanged) {
            return Ok(need);
        }
        self.make_place(queries, trigger, existing)?;
        Ok(need)
    }

    /// Resume or insert the branch's record as `need` says, with the trigger's session, which
    /// exists by now.
    fn meet_sandbox_need(
        &self,
        queries: &mut dyn Queries,
        trigger: &SandboxTrigger<'_>,
        need: SandboxNeed,
    ) -> Result<()> {
        match need {
            SandboxNeed::Unchanged => Ok(()),
            SandboxNeed::Resume(id) => {
                let resumed = queries
                    .resume_agent_branch_sandbox(&SandboxResume {
                        id,
                        trigger_session_id: trigger.session,
                        job_id: trigger.runtime.id(),
                        interval_id: trigger.runtime.id(),
                        at: trigger.at,
                    })
                    .context("resume the branch's sandbox record")?;
                if !resumed {
                    return Err(ApiError::internal(LockedRecord::NotResumed));
                }
                Ok(())
            }
            SandboxNeed::Insert { branch, restart } => {
                self.insert_sandbox(queries, trigger, branch, restart)
            }
        }
    }

    /// Insert the branch's new record, which starts at once with the trigger's session.
    fn insert_sandbox(
        &self,
        queries: &mut dyn Queries,
        trigger: &SandboxTrigger<'_>,
        branch: Uuid,
        restart: bool,
    ) -> Result<()> {
        let runtime = trigger.runtime;
        let inserted = queries
            .insert_agent_branch_sandbox(&NewBranchSandbox {
                id: runtime.id(),
                project_id: self.project().id,
                agent_branch_id: branch,
                restart,
                trigger_session_id: trigger.session,
                operation_id: runtime.id(),
                job_id: runtime.id(),
                interval_id: runtime.id(),
                at: trigger.at,
            })
            .context("store the branch's sandbox record")?;
        if !inserted {
            return Err(ApiError::internal(LockedRecord::Present));
        }
        Ok(())
    }

    /// Record that a reader shows the branch, on its current record while that record starts
    /// or runs. The report never starts or resumes a sandbox.
    pub(super) fn report_reader(
        &self,
        queries: &mut dyn Queries,
        branch: Uuid,
        at: DateTime<Utc>,
    ) -> Result<Reply> {
        queries
            .agent_branch(self.project().id, branch)
            .context("read the reported agent branch")?
            .ok_or(ApiError::NotFound)?;
        queries
            .record_agent_sandbox_reader(branch, at)
            .context("record the reader of the branch's sandbox")?;
        Ok(Reply::empty())
    }
}

/// Lock the current record of a branch that exists, and read what a message needs of it.
fn locked_need(queries: &mut dyn Queries, branch: Uuid) -> Result<SandboxNeed> {
    let record = queries
        .lock_agent_branch_sandbox(branch)
        .context("lock the branch's sandbox record")?;
    Ok(match record {
        Some(record) if record.state == BranchSandboxState::Paused => {
            SandboxNeed::Resume(record.id)
        }
        Some(_) => SandboxNeed::Unchanged,
        None => SandboxNeed::Insert {
            branch,
            restart: true,
        },
    })
}
