//! The branch sandbox of a start or a message, and the reader reports of a branch.
//!
//! A start or a message starts or resumes the sandbox record of its branch in one sandbox step
//! around the route's own write of the message. The step takes its locks in the order that
//! [`mkc_store_interface::agent_sandboxes`] gives. A refusal returns before the transaction
//! commits, so it leaves no write.

use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_domain::ids::UserId;
use mkc_store_interface::agent_sandboxes::{
    BranchSandbox, BranchSandboxState, NewBranchSandbox, SandboxResume,
};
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

/// The locked sandbox step of one branch, with the state before a start or resume.
pub(super) struct SandboxStep {
    branch: MessageBranch,
    record: Option<BranchSandbox>,
}

impl SandboxStep {
    pub(super) fn lock(queries: &mut dyn Queries, branch: MessageBranch) -> Result<Self> {
        let record = match branch {
            MessageBranch::Existing(id) => queries
                .lock_agent_branch_sandbox(id)
                .context("lock the branch's sandbox record")?,
            MessageBranch::New(_) => None,
        };
        Ok(Self { branch, record })
    }

    pub(super) fn running(&self) -> Option<Uuid> {
        self.record
            .as_ref()
            .filter(|record| record.state == BranchSandboxState::Running)
            .map(|record| record.id)
    }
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
    /// Make a place under the limit when needed, then prepare the message write.
    /// A start can insert its trigger session in `prepare`. For a running record,
    /// `prepare` can queue commands before any existing session row is locked.
    /// The message is stored after the sandbox step has finished.
    pub(super) fn with_sandbox_step<T>(
        &self,
        queries: &mut dyn Queries,
        trigger: &SandboxTrigger<'_>,
        step: SandboxStep,
        prepare: impl FnOnce(&mut dyn Queries, Option<Uuid>) -> Result<T>,
    ) -> Result<T> {
        if let Some(record) = &step.record
            && matches!(
                record.state,
                BranchSandboxState::Starting | BranchSandboxState::Running
            )
        {
            return prepare(queries, step.running());
        }
        let existing = match step.branch {
            MessageBranch::New(_) => None,
            MessageBranch::Existing(id) => Some(id),
        };
        self.make_place(queries, trigger, existing)?;
        let prepared = prepare(queries, None)?;
        match step.record {
            Some(record) => {
                let resumed = queries
                    .resume_agent_branch_sandbox(&SandboxResume {
                        id: record.id,
                        trigger_session_id: trigger.session,
                        job_id: trigger.runtime.id(),
                        interval_id: trigger.runtime.id(),
                        at: trigger.at,
                    })
                    .context("resume the branch's sandbox record")?;
                if !resumed {
                    return Err(ApiError::internal(LockedRecord::NotResumed));
                }
            }
            None => {
                let branch = match step.branch {
                    MessageBranch::New(id) | MessageBranch::Existing(id) => id,
                };
                self.insert_sandbox(queries, trigger, branch, existing.is_some())?;
            }
        }
        Ok(prepared)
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
