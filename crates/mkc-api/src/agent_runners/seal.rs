//! Seal the runner protocol bytes for one command ID and sandbox.

use std::sync::Arc;

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use ring::rand::SystemRandom;
use runner_protocol::codec::{self, Message};
use runner_protocol::commands::Command;
use uuid::Uuid;

use crate::secret_sealing::{Error, KeyRing, SealingNonce};

use super::commands::TurnRunnerCommand;

#[cfg_attr(test, unimock::unimock(api = CommandSealMock))]
pub(super) trait CommandSeal: Send + Sync {
    fn seal(&self, sandbox: Uuid, command_id: &str, plaintext: &[u8]) -> Option<(String, Vec<u8>)>;
    fn open(&self, row: &QueuedRunnerCommand) -> Option<Command>;
}

/// Open a waiting row and log only its identifiers if it does not open.
pub(super) fn open_waiting(row: &QueuedRunnerCommand, seal: &dyn CommandSeal) -> Option<Command> {
    let command = seal.open(row);
    if command.is_none() {
        tracing::warn!(sandbox_id = %row.sandbox_id, row_id = row.id, "cannot open runner command");
    }
    command
}

pub(super) struct KeyRingCommandSeal {
    keys: Arc<KeyRing>,
    nonce: fn() -> Result<SealingNonce, Error>,
}

impl KeyRingCommandSeal {
    pub(super) fn new(keys: Arc<KeyRing>) -> Self {
        Self {
            keys,
            nonce: || SealingNonce::generate(&SystemRandom::new()),
        }
    }
}

impl CommandSeal for KeyRingCommandSeal {
    fn seal(&self, sandbox: Uuid, command_id: &str, plaintext: &[u8]) -> Option<(String, Vec<u8>)> {
        let sealed = self
            .keys
            .seal(
                (self.nonce)().ok()?,
                associated_data(sandbox, command_id).as_bytes(),
                plaintext,
            )
            .ok()?;
        Some((sealed.key_id, sealed.bytes))
    }

    fn open(&self, row: &QueuedRunnerCommand) -> Option<Command> {
        let plaintext = self
            .keys
            .open(
                &row.secret_key_id,
                associated_data(row.sandbox_id, &row.command_id).as_bytes(),
                &row.sealed,
            )
            .ok()?;
        let Message::Command(Command::Builtin(command)) = codec::decode(plaintext.expose()).ok()?
        else {
            return None;
        };
        let command = TurnRunnerCommand::from_builtin(command)?;
        (command.command_id().as_str() == row.command_id).then(|| command.into_command())
    }
}

fn associated_data(sandbox: Uuid, command_id: &str) -> String {
    format!("mokly/agent-runner-command/v1/{sandbox}/{command_id}")
}

#[cfg(test)]
#[path = "_tests_/seal_tests.rs"]
mod tests;
