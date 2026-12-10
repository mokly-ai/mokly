//! Definitive results of the branch sandbox operations.

use sandbox_interface::ProviderRef;
use uuid::Uuid;

/// The result of a check out. The clone token file is gone in each result.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CheckoutOutcome {
    /// The work tree at `/workspace/repo` is on the agent branch.
    CheckedOut {
        /// The branch whose tip the check out used.
        source: CheckoutSource,
    },
    /// GitHub does not have the start branch. Nothing was cloned.
    StartBranchMissing,
    /// A step failed. The work tree is not usable.
    Failed {
        /// The step that failed.
        step: CheckoutStep,
        /// The exit code of the step's process, when it exited normally.
        exit_code: Option<i32>,
    },
}

/// The source of the checked out commit.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CheckoutSource {
    /// The start branch, on which the check out made the agent branch.
    StartBranch,
    /// The agent branch as GitHub has it.
    AgentBranch,
}

/// A step of the check out.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CheckoutStep {
    /// The write of the clone token file.
    Credentials,
    /// The search for a branch with `git ls-remote`.
    FindBranch,
    /// The removal of an earlier work tree and the clone.
    Clone,
    /// The fetch of the agent branch into FETCH_HEAD.
    FetchAgentBranch,
    /// The creation of the agent branch.
    AgentBranch,
    /// The Git setting of the agent branch's merge base.
    MergeBase,
    /// The removal of the clone token file.
    DeleteCredentials,
}

/// The result of a dependency install.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum InstallOutcome {
    /// The package manager of the nearest tracked lockfile installed the dependencies.
    Installed,
    /// No tracked lockfile, or only a Bun lockfile, so nothing ran.
    NothingToInstall,
    /// A probe or the install failed.
    Failed {
        /// The exit code of the failed process, when it exited normally.
        exit_code: Option<i32>,
    },
    /// The step's time limit passed.
    TimedOut,
}

/// The result of a resume.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ResumeOutcome {
    /// The sandbox runs, and its provider timeout starts again.
    Running,
    /// The provider no longer has the sandbox.
    Gone,
}

/// The state of a sandbox as the provider reports it.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ProviderState {
    /// The sandbox runs or the provider is still creating it.
    Running,
    /// The sandbox is paused.
    Paused,
    /// The provider no longer has the sandbox: it is not found, destroyed or failed.
    Gone,
}

/// One sandbox of the branch deployment, as the provider lists it.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InventoryEntry {
    /// The record ID from the provider's metadata, when it has one.
    pub record_id: Option<Uuid>,
    /// The create operation ID from the provider's metadata, when it has one.
    pub create_operation_id: Option<Uuid>,
    /// The provider's reference of the sandbox.
    pub provider_ref: ProviderRef,
    /// The provider's state of the sandbox.
    pub state: ProviderState,
}
