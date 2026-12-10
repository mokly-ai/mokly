//! A claimed job, its outcomes and its guarded writes.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_branch_sandbox::error::Error;
use mkc_branch_sandbox::request::SandboxRecord;
use mkc_store_interface::agent_sandboxes::{
    BranchSandbox, BranchSandboxSetup, BranchSandboxState, SandboxEndCause, SandboxJob,
};
use sandbox_interface::ProviderRef;

use crate::error::Result;
use crate::records::{self, Guard, RecordKey};
use crate::store::{read, write};
use crate::timing::{ATTEMPTS, LINK_POLL, LINK_WAIT, after};

use super::service::JobParts;

/// How a job ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Outcome {
    /// The job did its work and cleared itself.
    Finished,
    /// The job ended its record with this cause.
    Ended(SandboxEndCause),
    /// A step failed. The next claim of the job tries again.
    Retry,
    /// The record no longer has this job, so the job stopped.
    Superseded,
    /// The job used its attempts and cleared itself.
    GaveUp,
}

/// The result of one step of a job: go on with a value, or stop with an outcome.
pub(super) enum Step<T = ()> {
    /// Go on to the next step.
    Next(T),
    /// Stop the job.
    Stop(Outcome),
}

/// A claimed job of one record.
pub(super) struct JobRun {
    pub(super) parts: Arc<JobParts>,
    pub(super) record: BranchSandbox,
    pub(super) job: SandboxJob,
}

impl JobRun {
    /// The identity of the record and its branch.
    pub(super) fn key(&self) -> RecordKey {
        RecordKey {
            id: self.record.id,
            project_id: self.record.project_id,
            branch_id: self.record.agent_branch_id,
        }
    }

    /// The record as the provider correlates its sandbox.
    pub(super) fn sandbox(&self) -> SandboxRecord {
        SandboxRecord {
            id: self.record.id,
            create_operation_id: self.record.operation_id,
            project_id: self.record.project_id.0,
        }
    }

    /// Whether the job used its attempts before this claim, which the claim counted.
    pub(super) fn spent(&self) -> bool {
        self.job.attempts > ATTEMPTS
    }

    /// Whether this claim is the last attempt of the job.
    pub(super) fn last_attempt(&self) -> bool {
        self.job.attempts >= ATTEMPTS
    }

    /// Set the record's setup step while it still has this job.
    pub(super) async fn set_setup(&self, setup: BranchSandboxSetup) -> Result<bool> {
        let (id, job) = (self.record.id, self.job.id);
        write(
            &self.parts.store,
            "set a sandbox setup step",
            move |queries| queries.set_agent_sandbox_setup(id, job, setup),
        )
        .await
    }

    /// Store the provider reference while the record still has this job.
    pub(super) async fn set_provider_ref(&self, reference: &ProviderRef) -> Result<bool> {
        let (id, job, reference) = (self.record.id, self.job.id, reference.as_str().to_owned());
        write(
            &self.parts.store,
            "set a sandbox provider reference",
            move |queries| queries.set_agent_sandbox_provider_ref(id, job, &reference),
        )
        .await
    }

    /// Record the renewal of the provider timeout that a provider call of the job made, at `at`,
    /// a time taken before the call, so that no recorded timeout end is later than the provider's
    /// own pause. The job's guarded writes, not the renewal, decide whether the job goes on.
    pub(super) async fn renewed(&self, at: DateTime<Utc>) -> Result<()> {
        let (id, interval) = (self.record.id, self.parts.runtime.id());
        write(
            &self.parts.store,
            "record a sandbox timeout renewal",
            move |queries| queries.record_agent_sandbox_renewal(id, at, interval),
        )
        .await?;
        Ok(())
    }

    /// Clear the job while it is still the record's, which makes a starting record run.
    async fn clear(&self) -> Result<bool> {
        let (id, job) = (self.record.id, self.job.id);
        write(&self.parts.store, "finish a sandbox job", move |queries| {
            queries.finish_agent_sandbox_job(id, job)
        })
        .await
    }

    /// Finish the job.
    pub(super) async fn finish(&self) -> Result<Outcome> {
        Ok(match self.clear().await? {
            true => {
                if self.record.state == BranchSandboxState::Starting
                    && let Some(turns) = &self.parts.turns
                {
                    turns.sandbox_running(self.record.id);
                }
                Outcome::Finished
            }
            false => Outcome::Superseded,
        })
    }

    /// Give the job up after its attempts.
    pub(super) async fn give_up(&self) -> Result<Outcome> {
        Ok(match self.clear().await? {
            true => Outcome::GaveUp,
            false => Outcome::Superseded,
        })
    }

    /// End the record with `cause` while it still has this job.
    pub(super) async fn end(&self, cause: SandboxEndCause) -> Result<Outcome> {
        let (key, job) = (self.key(), self.job.id);
        let (at, destroy) = (self.parts.runtime.now(), self.parts.runtime.id());
        let turns = self.parts.turns.clone();
        let ended = write(&self.parts.store, "end a sandbox record", move |queries| {
            records::end(
                queries,
                turns.as_deref(),
                key,
                Guard::Job(job),
                cause,
                at,
                destroy,
            )
        })
        .await?;
        Ok(match ended {
            true => Outcome::Ended(cause),
            false => Outcome::Superseded,
        })
    }

    /// Leave a failed step to the next claim, or end the record with `cause` after the last
    /// attempt.
    pub(super) async fn retry(&self, cause: SandboxEndCause) -> Result<Outcome> {
        if self.last_attempt() {
            return self.end(cause).await;
        }
        Ok(Outcome::Retry)
    }

    /// The rule for a failed provider step: a gone sandbox ends the record at once, and any
    /// other failure is retried.
    pub(super) async fn failure(&self, error: &Error, cause: SandboxEndCause) -> Result<Outcome> {
        tracing::warn!(
            sandbox_id = %self.record.id,
            job = ?self.job.kind,
            attempt = self.job.attempts,
            %error,
            "a sandbox provider step failed"
        );
        if matches!(error, Error::Gone) {
            return self.end(cause).await;
        }
        self.retry(cause).await
    }

    /// Wait until the record's current link is online, then finish the job. End the record
    /// with `cause` when the link is not online within the wait.
    pub(super) async fn wait_for_link(&self, cause: SandboxEndCause) -> Result<Outcome> {
        let deadline = after(self.parts.runtime.now(), LINK_WAIT);
        loop {
            if self.link_online().await? {
                return self.finish().await;
            }
            if self.parts.runtime.now() >= deadline {
                return self.end(cause).await;
            }
            self.parts.clock.sleep(LINK_POLL).await;
        }
    }

    async fn link_online(&self) -> Result<bool> {
        let id = self.record.id;
        read(&self.parts.store, "read a sandbox link", move |queries| {
            Ok(queries
                .connect_link_state(id)?
                .is_some_and(|link| link.online))
        })
        .await
    }
}
