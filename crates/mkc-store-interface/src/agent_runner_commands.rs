//! The runner commands that wait for the runner of a branch sandbox.
//!
//! A command waits, sealed, from the transaction of its caller until the API stores the first end
//! of its turn, the sandbox record ends, or the API deletes the row because the runner's receiver
//! refused to send it after the end of its turn. A read returns the waiting commands of a sandbox
//! in queue order; the API decides when each one goes to the runner. The queue stores the sealed
//! bytes only and never sees the text of a command.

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
