//! Turn work that follows a sandbox change.

use uuid::Uuid;

/// Session turn work supplied by the API.
pub trait SandboxTurns: Send + Sync {
    /// A sandbox finished starting or resuming. Its transaction has committed.
    fn sandbox_running(&self, sandbox: Uuid);
}
