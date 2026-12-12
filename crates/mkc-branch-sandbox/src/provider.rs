//! The one trait that the API's worker calls for each provider step of a record.

use async_trait::async_trait;
use sandbox_interface::ProviderRef;

use crate::error::Result;
use crate::outcome::{
    CheckoutOutcome, InstallOutcome, InventoryEntry, ProviderState, ResumeOutcome,
};
use crate::request::{CheckoutRequest, ConnectRequest, InstallRequest, SandboxRecord};

/// Provider-neutral operations on the sandbox of one agent branch.
///
/// Every operation is safe to call again after an error, so a job that a
/// replica takes over can repeat its current step.
#[unimock::unimock(api = BranchSandboxProviderMock)]
#[async_trait]
pub trait BranchSandboxProvider: Send + Sync {
    /// Create the record's sandbox, or adopt the one that an earlier attempt
    /// of the same create operation made, and return its provider reference.
    ///
    /// The call finds an earlier sandbox first, and creates one only when
    /// none exists. An ambiguous create answer leads to one more search.
    async fn create(&self, record: SandboxRecord) -> Result<ProviderRef>;

    /// Clone the repository into `/workspace/repo` and put it on the agent
    /// branch, with a token file that the call always deletes before it returns.
    async fn check_out(
        &self,
        sandbox: ProviderRef,
        request: CheckoutRequest,
    ) -> Result<CheckoutOutcome>;

    /// Start `mokly connect` detached from `/home/user`, after the call stops
    /// the connect that an earlier attempt for the sandbox started.
    async fn start_connect(&self, sandbox: ProviderRef, request: ConnectRequest) -> Result<()>;

    /// Install the dependencies of the nearest tracked lockfile, in the
    /// lockfile order of the cloud builds, within the request's time limit.
    async fn install(
        &self,
        sandbox: ProviderRef,
        request: InstallRequest,
    ) -> Result<InstallOutcome>;

    /// Resume a paused sandbox, or start the provider timeout of a running one again.
    async fn resume(&self, sandbox: ProviderRef) -> Result<ResumeOutcome>;

    /// Pause the sandbox. A sandbox that is gone counts as paused.
    async fn pause(&self, sandbox: ProviderRef) -> Result<()>;

    /// Read the provider's state of the sandbox.
    async fn inspect(&self, sandbox: ProviderRef) -> Result<ProviderState>;

    /// Destroy the sandbox. A sandbox that is gone counts as destroyed.
    async fn destroy(&self, sandbox: ProviderRef) -> Result<()>;

    /// Find the sandbox that the record's create operation made, when the
    /// caller does not know its provider reference.
    async fn find(&self, record: SandboxRecord) -> Result<Option<ProviderRef>>;

    /// List every sandbox of the branch deployment.
    async fn inventory(&self) -> Result<Vec<InventoryEntry>>;
}
