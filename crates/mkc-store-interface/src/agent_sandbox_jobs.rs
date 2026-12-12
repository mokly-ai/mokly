//! Sandbox record queries of the worker: the provider jobs, the end of a record, and the minute
//! and reconciler passes.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, ProjectId};
use uuid::Uuid;

use crate::agent_sandboxes::{BranchSandbox, BranchSandboxSetup, SandboxEndCause};
use crate::error::Result;

/// A record that a pass found, with the workspace whose row its transaction locks first.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SandboxCandidate {
    /// The record ID.
    pub id: Uuid,
    /// The workspace of the record's project.
    pub workspace: OrganizationId,
    /// The project of the agent branch.
    pub project_id: ProjectId,
    /// The agent branch.
    pub agent_branch_id: Uuid,
}

/// An unpaused record whose provider timeout is due for renewal.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SandboxRenewal {
    /// The record ID.
    pub id: Uuid,
    /// The provider's sandbox reference.
    pub provider_ref: String,
}

/// Record queries of the worker's jobs and passes.
#[unimock::unimock(api = AgentSandboxJobsMock)]
pub trait AgentSandboxJobs {
    /// Claim up to `limit` jobs whose claim is absent or ended at `now`, oldest claim first,
    /// hold each until `until` and count the claim. Skip records that another transaction locked.
    fn claim_agent_sandbox_jobs(
        &mut self,
        now: DateTime<Utc>,
        until: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<BranchSandbox>>;
    /// Hold a job until `until` while it is still the record's job.
    fn extend_agent_sandbox_job(
        &mut self,
        id: Uuid,
        job: Uuid,
        until: DateTime<Utc>,
    ) -> Result<bool>;
    /// Release the claim of a job while it is still the record's job, so that any worker can
    /// claim it at once. The release gives back the attempt that the claim counted, because a
    /// worker that stops is not a failure of the job.
    fn release_agent_sandbox_job(&mut self, id: Uuid, job: Uuid) -> Result<bool>;
    /// Set the setup step while the job is still the record's job.
    fn set_agent_sandbox_setup(
        &mut self,
        id: Uuid,
        job: Uuid,
        setup: BranchSandboxSetup,
    ) -> Result<bool>;
    /// Set the provider's sandbox reference while the job is still the record's job.
    fn set_agent_sandbox_provider_ref(
        &mut self,
        id: Uuid,
        job: Uuid,
        provider_ref: &str,
    ) -> Result<bool>;
    /// Finish a job while it is still the record's job: clear the job, and make a `starting`
    /// record `running`. Return false when the job is no longer the record's, or when the
    /// setup of a `starting` record is not done.
    fn finish_agent_sandbox_job(&mut self, id: Uuid, job: Uuid) -> Result<bool>;
    /// End a record that has not ended at `at` with `cause`: clear its start and reader times,
    /// close its open interval, lock its runner state, delete its waiting runner commands, and
    /// give it the `destroy` job `job` with no claim. Return false for an ended record.
    fn end_agent_branch_sandbox(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        cause: SandboxEndCause,
        job: Uuid,
    ) -> Result<bool>;
    /// Append a `sandbox` event with `cause` and no actor to each session of a branch, in
    /// session ID order. Return the number of events.
    fn append_agent_sandbox_events(
        &mut self,
        branch: Uuid,
        at: DateTime<Utc>,
        cause: SandboxEndCause,
    ) -> Result<usize>;
    /// List the unpaused records that are not busy at `now` and whose idle time began at or
    /// before `idle_since`, longest idle first.
    fn idle_agent_sandboxes(
        &mut self,
        now: DateTime<Utc>,
        idle_since: DateTime<Utc>,
    ) -> Result<Vec<SandboxCandidate>>;
    /// List the `running` records whose current link has been offline since at or before
    /// `cutoff`.
    fn offline_agent_sandboxes(&mut self, cutoff: DateTime<Utc>) -> Result<Vec<SandboxCandidate>>;
    /// List the unpaused records with a provider reference whose provider timeout was never
    /// renewed, or last renewed at or before `cutoff`.
    fn agent_sandbox_renewals_due(&mut self, cutoff: DateTime<Utc>) -> Result<Vec<SandboxRenewal>>;
    /// Record a renewal of the provider timeout of an unpaused record at `at`, a time no later
    /// than the provider call that renewed it. A renewal never moves the time back. A renewal
    /// after the timeout end of the open interval closes that interval at its timeout end and
    /// opens the interval `interval` at `at`, because the provider paused the sandbox in between.
    /// Return false for a record that is not unpaused.
    fn record_agent_sandbox_renewal(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        interval: Uuid,
    ) -> Result<bool>;
    /// Whether a sandbox ID names a record that has not ended and that the create operation
    /// `operation` made.
    fn agent_sandbox_held(&mut self, id: Uuid, operation: Uuid) -> Result<bool>;
    /// Read the record of a sandbox ID with its state and its job, an ended record included.
    fn agent_branch_sandbox(&mut self, id: Uuid) -> Result<Option<BranchSandbox>>;
}
