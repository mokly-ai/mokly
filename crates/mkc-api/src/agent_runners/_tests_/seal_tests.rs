//! Authenticate the sandbox and command ID of each sealed row.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_protocol::codec::{self, Message};
use runner_protocol::commands::{BuiltinCommand, Command};
use uuid::Uuid;

use super::super::fixtures::{SANDBOX, row, turn};
use super::{CommandSeal, KeyRing, KeyRingCommandSeal, SealingNonce};

fn cipher() -> KeyRingCommandSeal {
    KeyRingCommandSeal {
        keys: Arc::new(
            KeyRing::new([("current-key".to_owned(), [2; 32])])
                .unwrap()
                .unwrap(),
        ),
        nonce: || Ok(SealingNonce::from_test_bytes([3; 12])),
    }
}

fn sealed_turn(cipher: &KeyRingCommandSeal, bound_id: &str) -> (QueuedRunnerCommand, Command) {
    let command = Command::Builtin(BuiltinCommand::Turn(Box::new(turn())));
    let bytes = codec::encode(&Message::Command(command.clone())).unwrap();
    let (secret_key_id, sealed) = cipher.seal(SANDBOX, bound_id, &bytes).unwrap();
    let row = QueuedRunnerCommand {
        sealed,
        secret_key_id,
        ..row(10, bound_id)
    };
    (row, command)
}

#[test]
fn opens_a_sealed_turn_only_for_its_sandbox() {
    let cipher = cipher();
    let (row, command) = sealed_turn(&cipher, "c-turn");
    assert_eq!(cipher.open(&row), Some(command));
    assert_eq!(
        cipher.open(&QueuedRunnerCommand {
            sandbox_id: Uuid::from_u128(2),
            ..row
        }),
        None
    );
}

#[test]
fn a_turn_sealed_for_another_command_id_does_not_open() {
    let cipher = cipher();
    let (row, _) = sealed_turn(&cipher, "another-id");
    assert_eq!(
        cipher.open(&QueuedRunnerCommand {
            command_id: "c-turn".to_owned(),
            ..row
        }),
        None
    );
}

#[test]
fn the_decoded_command_must_name_its_own_row() {
    let cipher = cipher();
    let (row, _) = sealed_turn(&cipher, "another-id");
    assert_eq!(cipher.open(&row), None);
}
