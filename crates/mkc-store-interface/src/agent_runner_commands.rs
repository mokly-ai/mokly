//! The runner commands that wait for the runner of a branch sandbox.
//!
//! A command waits, sealed, until the runner reports its turn's end, the sandbox record ends,
//! or the receiver refuses it. An API end at spent minutes or token expiry keeps the commands.
//! The waiting start command keeps the session's next turn from dispatching before the runner
//! ends the old turn. A read returns the waiting commands of a sandbox in queue order.

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::error::Result;

/// A runner command to queue, sealed for its row.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewRunnerCommand {
    /// The sandbox record whose runner gets the command.
    pub sandbox_id: Uuid,
    /// The runner protocol's `commandId`, unique among the commands of the sandbox.
    pub command_id: String,
    /// The runner protocol's `turnId` of the command's turn.
    pub turn_id: String,
    /// ID of the key that sealed the command.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the command.
    pub sealed: Vec<u8>,
    /// Time of the queue write.
    pub created_at: DateTime<Utc>,
}

/// A runner command that waits in the queue.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct QueuedRunnerCommand {
    /// The position in the queue: a command queued later has a higher ID.
    pub id: i64,
    /// The sandbox record whose runner gets the command.
    pub sandbox_id: Uuid,
    /// The runner protocol's `commandId`, unique among the commands of the sandbox.
    pub command_id: String,
    /// The runner protocol's `turnId` of the command's turn.
    pub turn_id: String,
    /// ID of the key that sealed the command.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the command.
    pub sealed: Vec<u8>,
}

/// Queries of the runner command queue, used inside the caller's transaction.
#[unimock::unimock(api = AgentRunnerCommandsMock)]
pub trait AgentRunnerCommands {
    /// Queue a command for its sandbox. Its commit notifies the replicas with the sandbox ID.
    /// Return false, and change nothing, when the sandbox already has a waiting command with the
    /// same command ID.
    fn queue_agent_runner_command(&mut self, command: &NewRunnerCommand) -> Result<bool>;
    /// Read the waiting commands of a sandbox in queue order.
    fn waiting_agent_runner_commands(&mut self, sandbox: Uuid) -> Result<Vec<QueuedRunnerCommand>>;
    /// Delete one waiting command of the sandbox. An absent row leaves the queue unchanged.
    fn delete_waiting_agent_runner_command(&mut self, sandbox: Uuid, id: i64) -> Result<()>;
}
