//! Commands that the caller can queue in the transaction of a turn.

use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_store_interface::agent_runner_commands::NewRunnerCommand;
use mkc_store_interface::error::{self, Result};
use mkc_store_interface::store::Queries;
use runner_protocol::codec::{self, Message};
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::ids::{CommandId, TurnId};
use runner_protocol::turns::{MessageCommand, NoticeCommand, TurnCommand, TurnControl};
use uuid::Uuid;

use super::error::Error;
use super::seal::CommandSeal;

/// One command in the durable queue of a turn.
#[derive(Clone, Debug, PartialEq)]
pub enum TurnRunnerCommand {
    /// Start a turn.
    Turn(Box<TurnCommand>),
    /// Add a message to a turn.
    Message(MessageCommand),
    /// Interrupt the current reply of a turn.
    Interrupt(TurnControl),
    /// Stop a turn.
    Stop(TurnControl),
    /// Give app notes to a turn.
    Notice(NoticeCommand),
}

impl TurnRunnerCommand {
    /// Borrow the command ID that is stable across sends.
    pub fn command_id(&self) -> &CommandId {
        match self {
            Self::Turn(command) => &command.command_id,
            Self::Message(command) => &command.command_id,
            Self::Interrupt(command) | Self::Stop(command) => &command.command_id,
            Self::Notice(command) => &command.command_id,
        }
    }

    /// Borrow the ID of the turn that this command targets.
    pub fn turn_id(&self) -> &TurnId {
        match self {
            Self::Turn(command) => &command.turn_id,
            Self::Message(command) => &command.turn_id,
            Self::Interrupt(command) | Self::Stop(command) => &command.turn_id,
            Self::Notice(command) => &command.turn_id,
        }
    }

    /// Convert to the command that the runner protocol sends.
    pub fn into_command(self) -> Command {
        Command::Builtin(match self {
            Self::Turn(command) => BuiltinCommand::Turn(command),
            Self::Message(command) => BuiltinCommand::Message(command),
            Self::Interrupt(command) => BuiltinCommand::Interrupt(command),
            Self::Stop(command) => BuiltinCommand::Stop(command),
            Self::Notice(command) => BuiltinCommand::Notice(command),
        })
    }

    pub(super) fn from_builtin(command: BuiltinCommand) -> Option<Self> {
        match command {
            BuiltinCommand::Turn(command) => Some(Self::Turn(command)),
            BuiltinCommand::Message(command) => Some(Self::Message(command)),
            BuiltinCommand::Interrupt(command) => Some(Self::Interrupt(command)),
            BuiltinCommand::Stop(command) => Some(Self::Stop(command)),
            BuiltinCommand::Notice(command) => Some(Self::Notice(command)),
            _ => None,
        }
    }
}

/// Write a runner command as part of the caller's transaction.
#[cfg_attr(test, unimock::unimock(api = RunnerCommandsMock))]
pub trait RunnerCommands: Send + Sync {
    /// Seal and queue a command. Return false if that command ID already waits for the sandbox.
    fn queue(
        &self,
        queries: &mut dyn Queries,
        sandbox: Uuid,
        command: TurnRunnerCommand,
    ) -> Result<bool>;
}

pub(super) struct SealedRunnerCommands {
    pub(super) runtime: Arc<dyn Runtime>,
    pub(super) seal: Arc<dyn CommandSeal>,
}

impl RunnerCommands for SealedRunnerCommands {
    fn queue(
        &self,
        queries: &mut dyn Queries,
        sandbox: Uuid,
        command: TurnRunnerCommand,
    ) -> Result<bool> {
        let command_id = command.command_id().as_str().to_owned();
        let turn_id = command.turn_id().as_str().to_owned();
        let Ok(plaintext) = codec::encode(&Message::Command(command.into_command())) else {
            return Err(error::Error::internal(Error::EncodeCommand));
        };
        let (secret_key_id, sealed) = self
            .seal
            .seal(sandbox, &command_id, &plaintext)
            .ok_or_else(|| error::Error::internal(Error::SealCommand))?;
        queries.queue_agent_runner_command(&NewRunnerCommand {
            sandbox_id: sandbox,
            command_id,
            turn_id,
            secret_key_id,
            sealed,
            created_at: self.runtime.now(),
        })
    }
}

#[cfg(test)]
#[path = "_tests_/commands_tests.rs"]
mod tests;
