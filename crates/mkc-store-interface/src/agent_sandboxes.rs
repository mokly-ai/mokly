//! Branch sandbox records, the one sandbox of each agent branch, and their queries in the API's
//! start, send, reader and connect exchange transactions.
//!
//! A record's ID is also the connect `sandbox_id` of its codes and links and the provider's
//! sandbox ID. A branch has at most one record that has not ended.
//!
//! # Lock order
//!
//! The sandbox transactions lock the workspace row, sandbox records, interval rows, runner state
//! rows, waiting runner commands, turn rows, session rows and message rows in that order. A
//! transaction that locks existing rows of more than one kind takes them in that order. A write that changes one
//! record in one statement, such as a reader report or a job's claim, setup step or finish, takes
//! no workspace lock.
//!
//! The insert of a waiting runner command locks its sandbox record too, through the foreign key
//! of the command row. So a transaction queues a command after its record locks and before it
//! locks a turn or session row. A new sandbox's trigger session must exist for its foreign
//! key. When this is a new session, its insert takes no lock on an existing session row.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, ProjectId};
use uuid::Uuid;

use crate::error::Result;

/// The seconds after which the provider pauses a branch sandbox on its own when nobody renews its
/// timeout. The composition of the provider gives the provider this timeout, and each unpaused
/// interval of a record ends no later than its timeout end: the later of the record's newest
/// renewal and the interval's start, plus these seconds.
pub const PROVIDER_TIMEOUT_SECONDS: u32 = 900;

/// The lifecycle state of a sandbox record.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BranchSandboxState {
    /// Started or resumed, until the provider work is done and the link is online.
    Starting,
    /// Ready for a turn.
    Running,
    /// Paused. Its provider sandbox keeps its files.
    Paused,
    /// Ended for good. An ended record keeps its end cause.
    Ended,
}

/// The setup step of a record. A new record starts at `Cloning`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BranchSandboxSetup {
    /// The provider create and the clone of the branch.
    Cloning,
    /// The start of `mokly connect` and its screens.
    StartingScreens,
    /// The install of the dependencies.
    Installing,
    /// The setup is complete.
    Done,
}

/// Why a sandbox record ended. A `sandbox` session event carries the same cause.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SandboxEndCause {
    /// The sandbox was lost.
    Lost,
    /// GitHub no longer has the start branch.
    StartBranchMissing,
    /// The clone failed.
    CloneFailed,
    /// The start failed after the clone.
    StartFailed,
    /// The project or its repository link is missing.
    NoRepository,
    /// No installation selects the linked repository any more.
    RepositoryNotSelected,
    /// The installation of the linked repository is missing.
    InstallationMissing,
    /// GitHub suspended the installation.
    InstallationSuspended,
    /// The installation is not connected to Mokly.
    InstallationDisconnected,
    /// The installation is bound to another workspace.
    InstallationElsewhere,
}

/// The provider work of a record's job.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SandboxJobKind {
    /// Create the provider sandbox, or continue the setup from its step.
    Create,
    /// Resume the paused provider sandbox.
    Resume,
    /// Pause the provider sandbox.
    Pause,
    /// Destroy the provider sandbox.
    Destroy,
}

/// The pending provider job of a record.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SandboxJob {
    /// The provider work to do.
    pub kind: SandboxJobKind,
    /// The job identity. A job writes only while it is still the record's job.
    pub id: Uuid,
    /// The end of the current claim, absent while no worker holds the job.
    pub claimed_until: Option<DateTime<Utc>>,
    /// The number of claims of this job.
    pub attempts: i32,
}

/// The end of a record.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SandboxEnd {
    /// The time at which the record ended.
    pub at: DateTime<Utc>,
    /// Why the record ended.
    pub cause: SandboxEndCause,
}

/// A stored sandbox record.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BranchSandbox {
    /// The record ID, also the connect `sandbox_id` and the provider's sandbox ID.
    pub id: Uuid,
    /// The project of the agent branch.
    pub project_id: ProjectId,
    /// The agent branch whose sandbox this is.
    pub agent_branch_id: Uuid,
    /// The lifecycle state.
    pub state: BranchSandboxState,
    /// The setup step.
    pub setup: BranchSandboxSetup,
    /// True for a record of a branch that existed before it, without a record that has not
    /// ended: its clone prefers the agent branch as pushed.
    pub restart: bool,
    /// The session whose message started or last resumed the record.
    pub trigger_session_id: Uuid,
    /// The provider create operation.
    pub operation_id: Uuid,
    /// The provider's sandbox reference, once the create returns it.
    pub provider_ref: Option<String>,
    /// The time of the insert.
    pub created_at: DateTime<Utc>,
    /// The latest start or resume, present exactly while the record is unpaused.
    pub unpaused_at: Option<DateTime<Utc>>,
    /// The newest reader report since the latest start or resume.
    pub reader_at: Option<DateTime<Utc>>,
    /// The newest renewal of the provider's own timeout, at a time no later than the provider call
    /// that renewed it.
    pub renewed_at: Option<DateTime<Utc>>,
    /// The end, present exactly while the state is `Ended`.
    pub end: Option<SandboxEnd>,
    /// The pending provider job.
    pub job: Option<SandboxJob>,
}

/// A new record, with its first open interval.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewBranchSandbox {
    /// The record ID.
    pub id: Uuid,
    /// The project of the agent branch.
    pub project_id: ProjectId,
    /// The agent branch, which has no record that has not ended.
    pub agent_branch_id: Uuid,
    /// True when the branch existed before this record, without a record that has not ended:
    /// after a lost sandbox, or for a branch made before sandbox records.
    pub restart: bool,
    /// The session whose message starts the record.
    pub trigger_session_id: Uuid,
    /// The provider create operation.
    pub operation_id: Uuid,
    /// The ID of the record's `create` job.
    pub job_id: Uuid,
    /// The ID of the first open interval.
    pub interval_id: Uuid,
    /// The start time: the insert, the first unpause and the start of the interval.
    pub at: DateTime<Utc>,
}

/// The resume of a paused record.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SandboxResume {
    /// The paused record.
    pub id: Uuid,
    /// The session whose message resumes the record.
    pub trigger_session_id: Uuid,
    /// The ID of the new job.
    pub job_id: Uuid,
    /// The ID of the new open interval.
    pub interval_id: Uuid,
    /// The resume time.
    pub at: DateTime<Utc>,
}

/// An unpaused record of a workspace, with the facts of the limit of two.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UnpausedSandbox {
    /// The record ID.
    pub id: Uuid,
    /// The project of the agent branch.
    pub project_id: ProjectId,
    /// The agent branch.
    pub agent_branch_id: Uuid,
    /// `Starting` or `Running`.
    pub state: BranchSandboxState,
    /// True while the record starts, runs a turn, or has a message waiting for a turn.
    pub busy: bool,
    /// The latest of the start or resume, the newest reader report, the newest event of a session
    /// of the branch, and the newest turn end of the branch.
    pub idle_since: DateTime<Utc>,
    /// The session of the newest running turn, oldest waiting message, or trigger, in that order.
    pub session_id: Uuid,
}

/// What the connect exchange compares with its code: the record's project, its branch name and
/// its end.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SandboxBinding {
    /// The project of the record.
    pub project_id: ProjectId,
    /// The current name of the record's agent branch.
    pub branch: String,
    /// Whether the record ended.
    pub ended: bool,
}

/// What an agent branch's read shows of its sandbox.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BranchSandboxFact {
    /// The current record starts, at this setup step.
    Starting(BranchSandboxSetup),
    /// The current record runs.
    Running,
    /// The current record is paused.
    Paused,
    /// The branch has no record that has not ended.
    Lost,
}

/// Record queries of the API's start, send, reader and connect exchange transactions.
#[unimock::unimock(api = AgentSandboxesMock)]
pub trait AgentSandboxes {
    /// Insert a record in state `starting`, at setup `cloning`, with its `create` job, unpaused
    /// from its start, and its first open interval. Return false, and insert nothing, when the
    /// branch already has a record that has not ended.
    fn insert_agent_branch_sandbox(&mut self, sandbox: &NewBranchSandbox) -> Result<bool>;
    /// Lock and read the current record of a branch, the one that has not ended.
    fn lock_agent_branch_sandbox(&mut self, branch: Uuid) -> Result<Option<BranchSandbox>>;
    /// Lock the named record, even when it has ended. Return false when it is absent.
    fn lock_agent_sandbox_record(&mut self, sandbox: Uuid) -> Result<bool>;
    /// Lock the unpaused records of a workspace in ID order, with the facts of the limit at
    /// `now`.
    fn lock_unpaused_agent_sandboxes(
        &mut self,
        workspace: OrganizationId,
        now: DateTime<Utc>,
    ) -> Result<Vec<UnpausedSandbox>>;
    /// Pause a `starting` or `running` record at `at`: clear its start and reader times, close
    /// its open interval, and give it the `pause` job `job` with no claim. Return false for a
    /// record in any other state.
    fn pause_agent_branch_sandbox(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        job: Uuid,
    ) -> Result<bool>;
    /// Resume a paused record: state `starting`, a new start time, trigger session and open
    /// interval, and a `resume` job when its setup is done, else a `create` job that continues
    /// from its setup step. Return false for a record that is not paused.
    fn resume_agent_branch_sandbox(&mut self, resume: &SandboxResume) -> Result<bool>;
    /// Record a reader report at `at` on the current record of a branch while it is unpaused.
    /// A report never moves the time back. Return false when the branch has no unpaused record.
    fn record_agent_sandbox_reader(&mut self, branch: Uuid, at: DateTime<Utc>) -> Result<bool>;
    /// Read the binding of the record of a sandbox ID for the connect exchange.
    fn agent_sandbox_binding(&mut self, id: Uuid) -> Result<Option<SandboxBinding>>;
}
