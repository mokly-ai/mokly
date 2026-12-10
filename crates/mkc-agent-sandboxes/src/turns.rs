//! Turn work that follows a sandbox change.

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_sandboxes::UnpausedSandbox;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

/// Session turn work supplied by the API.
#[cfg_attr(test, unimock::unimock(api = SandboxTurnsMock))]
pub trait SandboxTurns: Send + Sync {
    /// A sandbox finished starting or resuming. Its transaction has committed.
    fn sandbox_running(&self, sandbox: Uuid);
    /// Stop the turns of the records that the meter just paused in this transaction.
    fn minutes_spent(
        &self,
        queries: &mut dyn Queries,
        paused: &[UnpausedSandbox],
        at: DateTime<Utc>,
    ) -> Result<()>;
    /// End the turns of the record before the caller appends its sandbox events.
    fn sandbox_ended(
        &self,
        queries: &mut dyn Queries,
        sandbox: Uuid,
        branch: Uuid,
        at: DateTime<Utc>,
    ) -> Result<()>;
}
