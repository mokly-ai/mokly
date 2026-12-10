//! Typed commands and queue rows for the runner tests.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use mkc_store_interface::store::{Callback, Store};
use runner_protocol::commands::Command;
use runner_protocol::credentials::{LoginKind, TurnCredential};
use runner_protocol::ids::{CommandId, MessageId, ThreadId, TurnId};
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::turns::{Agent, AgentChoice, Effort, TurnCommand, TurnControl, UserMessage};
use uuid::Uuid;

use crate::secret_sealing::KeyRing;

use super::seal::{CommandSeal, KeyRingCommandSeal};

pub(super) const SANDBOX: Uuid = Uuid::from_u128(1);

pub(super) fn row(id: i64, command_id: &str) -> QueuedRunnerCommand {
    QueuedRunnerCommand {
        id,
        sandbox_id: SANDBOX,
        command_id: command_id.to_owned(),
        turn_id: "turn-1".to_owned(),
        secret_key_id: "test-key".to_owned(),
        sealed: Vec::new(),
    }
}

pub(super) fn control(command: &str, turn: &str) -> TurnControl {
    TurnControl {
        command_id: CommandId::new(command).unwrap(),
        thread_id: ThreadId::new("thread-1").unwrap(),
        turn_id: TurnId::new(turn).unwrap(),
    }
}

pub(super) fn user_message() -> UserMessage {
    UserMessage {
        id: MessageId::new("message-1").unwrap(),
        text: "Preview the edit".to_owned(),
    }
}

pub(super) fn turn() -> TurnCommand {
    TurnCommand {
        command_id: CommandId::new("c-turn").unwrap(),
        thread_id: ThreadId::new("thread-1").unwrap(),
        turn_id: TurnId::new("t-turn").unwrap(),
        choice: AgentChoice {
            agent: Agent::Claude,
            model: "claude-fixture".to_owned(),
            effort: Effort::Low,
            fast: false,
        },
        message: user_message(),
        credential: TurnCredential {
            gateway_url: "https://gateway.example/".to_owned(),
            token: SensitiveString::new("fixture-turn-token"),
            login_kind: LoginKind::ApiKey,
            account: None,
            prompt_cache_ttl: None,
            git_credential_url: None,
        },
        attachments: None,
        instructions: None,
        commit_author: None,
        mcp_servers: None,
        notices: None,
    }
}

/// Open the fixture's waiting commands through the real command seal.
pub(crate) fn open_commands(
    store: &dyn Store,
    sandbox: Uuid,
    key_id: &str,
    key: [u8; 32],
) -> Vec<Command> {
    let seal = KeyRingCommandSeal::new(Arc::new(
        KeyRing::new([(key_id.to_owned(), key)]).unwrap().unwrap(),
    ));
    let mut commands = Vec::new();
    store
        .read(&mut Callback(&mut |queries| {
            commands = queries
                .waiting_agent_runner_commands(sandbox)?
                .iter()
                .map(|row| seal.open(row).unwrap())
                .collect();
            Ok(())
        }))
        .unwrap();
    commands
}
