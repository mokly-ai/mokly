//! Command identity and the caller's transaction boundary.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{TimeZone, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::agent_runner_commands::{AgentRunnerCommandsMock, NewRunnerCommand};
use mkc_store_interface::error::Error;
use runner_protocol::codec::{self, Message};
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::turns::{MessageCommand, NoticeCommand};
use unimock::{MockFn, Unimock, matching};

use super::super::fixtures::{SANDBOX, control, turn, user_message};
use super::super::seal::CommandSealMock;
use super::{RunnerCommands, SealedRunnerCommands, TurnRunnerCommand};

#[test]
fn returns_the_command_and_turn_id_of_each_kind() {
    let message = control("c-message", "t-message");
    let notice = control("c-notice", "t-notice");
    let cases = [
        (
            TurnRunnerCommand::Turn(Box::new(turn())),
            "c-turn",
            "t-turn",
        ),
        (
            TurnRunnerCommand::Message(MessageCommand {
                command_id: message.command_id,
                thread_id: message.thread_id,
                turn_id: message.turn_id,
                message: user_message(),
                attachments: None,
            }),
            "c-message",
            "t-message",
        ),
        (
            TurnRunnerCommand::Interrupt(control("c-interrupt", "t-interrupt")),
            "c-interrupt",
            "t-interrupt",
        ),
        (
            TurnRunnerCommand::Stop(control("c-stop", "t-stop")),
            "c-stop",
            "t-stop",
        ),
        (
            TurnRunnerCommand::Notice(NoticeCommand {
                command_id: notice.command_id,
                thread_id: notice.thread_id,
                turn_id: notice.turn_id,
                notices: Vec::new(),
            }),
            "c-notice",
            "t-notice",
        ),
    ];
    for (command, id, turn) in cases {
        assert_eq!(
            (command.command_id().as_str(), command.turn_id().as_str()),
            (id, turn)
        );
    }
}

#[test]
fn queues_only_the_sealed_command_and_returns_the_insert_result() {
    let created_at = Utc.timestamp_opt(123, 0).single().unwrap();
    let writer = SealedRunnerCommands {
        runtime: Arc::new(Unimock::new(
            RuntimeMock::now.some_call(matching!()).returns(created_at),
        )),
        seal: Arc::new(Unimock::new(
            CommandSealMock::seal.some_call(matching!(_, _, _)).answers(
                &|_, sandbox, id, plaintext| {
                    assert_eq!((sandbox, id), (SANDBOX, "c-stop"));
                    assert_eq!(
                        codec::decode(plaintext).unwrap(),
                        Message::Command(Command::Builtin(BuiltinCommand::Stop(control(
                            "c-stop", "t-stop"
                        ))))
                    );
                    Some(("current-key".to_owned(), vec![14, 81]))
                },
            ),
        )),
    };
    let mut queries = Unimock::new(
        AgentRunnerCommandsMock::queue_agent_runner_command
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, row: &NewRunnerCommand| {
                assert_eq!(
                    *row,
                    NewRunnerCommand {
                        sandbox_id: SANDBOX,
                        command_id: "c-stop".to_owned(),
                        turn_id: "t-stop".to_owned(),
                        secret_key_id: "current-key".to_owned(),
                        sealed: vec![14, 81],
                        created_at,
                    }
                );
                Ok(false)
            })),
    );
    let repeat = writer
        .queue(
            &mut queries,
            SANDBOX,
            TurnRunnerCommand::Stop(control("c-stop", "t-stop")),
        )
        .unwrap();
    assert!(!repeat, "a repeat must return the store's false result");
}

#[test]
fn a_failed_seal_returns_an_internal_store_error() {
    let writer = SealedRunnerCommands {
        runtime: Arc::new(Unimock::new(())),
        seal: Arc::new(Unimock::new(
            CommandSealMock::seal
                .some_call(matching!(_, _, _))
                .returns(None),
        )),
    };
    let result = writer.queue(
        &mut Unimock::new(()),
        SANDBOX,
        TurnRunnerCommand::Stop(control("c-stop", "t-stop")),
    );
    assert!(matches!(result, Err(Error::Internal(_))), "{result:?}");
}
