//! Waiting-message dispatch after a warning or a removed login.

use mkc_api::agent_runners::TurnRunnerCommand;
use mkc_store_interface::agent_session_events::TurnEndState;
use mkc_store_interface::agent_sessions::SessionEventKind;
use runner_protocol::commands::BuiltinCommand;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::ids::{CommandId, MessageId};
use runner_protocol::turns::{MessageCommand, UserMessage};
use uuid::Uuid;

use crate::application_fixture::HttpApi;
use crate::fixture::{Harness, PROJECT, SANDBOX, now};
use crate::machine_fixture::board;
use crate::record_fixture::branch_of;

use super::fixture::REPLICA;
use super::runner_replica_fixture::RunnerReplica;
use super::turn_projection_fixture::{
    message, notices, open_turn, runner, session_events, waiting,
};

#[tokio::test]
async fn a_refused_steer_waits_and_is_dispatched_with_a_new_turn_id() {
    let db = Harness::new().unwrap();
    let session = waiting(&db);
    let link_replica = RunnerReplica::start(&db, REPLICA).await;
    let grant = link_replica.server.exchange(&db, SANDBOX, 73);
    let mut runner = runner(&db);
    let first = HttpApi::start_with_turns(&db, 100, true).await;
    let mut peer = link_replica
        .server
        .connect(&grant, board(&branch_of(SANDBOX)))
        .await;
    let (mut channel, turn) = open_turn(&mut runner, &mut peer).await;
    first.stop().await;

    let end = runner.finish_running(&turn.turn_id);
    runner
        .emit(&channel, BuiltinEvent::TurnCompleted(end))
        .await;
    runner
        .wait_for_confirmation(&mut channel, 5, "first turn ended on the runner")
        .await;
    let message_id = Uuid::from_u128(8_982);
    let turn_id = Uuid::parse_str(turn.turn_id.as_str()).unwrap();
    let command_id = CommandId::new(format!("message-{message_id}-{turn_id}")).unwrap();
    let body = "Also change the footer";
    db.transaction(|q| {
        let actor = q
            .agent_session(PROJECT, session.id, now())?
            .unwrap()
            .start
            .starter;
        q.append_agent_session_event(session.id, now(), &message(actor, message_id, body))?;
        assert_eq!(
            q.assign_agent_session_messages(session.id, &[message_id], turn_id)?,
            1
        );
        Ok(())
    });
    db.transaction(|q| {
        link_replica.commands.queue(
            q,
            SANDBOX,
            TurnRunnerCommand::Message(MessageCommand {
                command_id: command_id.clone(),
                thread_id: turn.thread_id.clone(),
                turn_id: turn.turn_id.clone(),
                message: UserMessage {
                    id: MessageId::new(message_id.to_string()).unwrap(),
                    text: body.into(),
                },
                attachments: None,
            }),
        )
    });
    runner
        .wait_for_confirmation(&mut channel, 6, "the runner's refusal of the late message")
        .await;
    assert!(matches!(runner.journal.emitted.last(),
        Some(BuiltinEvent::RunnerWarning(warning)) if warning.command_id.as_ref() == Some(&command_id)
            && warning.diagnostic.code.as_str() == "turn_not_running"
    ));
    assert!(
        db.transaction(|q| q.waiting_agent_session_messages(session.id))
            .is_empty()
    );

    let second = HttpApi::start_with_turns(&db, 200, true).await;
    runner
        .wait_for_commands(&mut channel, 3, "the dispatch of the refused message")
        .await;
    let [
        BuiltinCommand::Turn(_),
        BuiltinCommand::Message(_),
        BuiltinCommand::Turn(next),
    ] = channel.commands.as_slice()
    else {
        unreachable!("expected a turn, a late steer and a replacement turn")
    };
    assert_eq!(next.thread_id, turn.thread_id);
    assert_ne!(next.turn_id, turn.turn_id);
    assert_eq!(next.message.id.as_str(), message_id.to_string());
    assert_eq!(next.message.text, body);
    let queued = db.transaction(|q| q.waiting_agent_runner_commands(SANDBOX));
    assert_eq!(
        queued
            .iter()
            .map(|command| command.command_id.as_str())
            .collect::<Vec<_>>(),
        [format!("turn-{}", next.turn_id.as_str())]
    );
    assert!(
        db.transaction(|q| q.waiting_agent_session_messages(session.id))
            .is_empty()
    );
    let events = db.transaction(|q| q.agent_session_events(session.id, 0, 100));
    assert!(events.iter().any(
        |event| matches!(&event.kind, SessionEventKind::Turn(turn) if
        turn.turn_id.to_string() == next.turn_id.as_str() && turn.message_ids == [message_id])
    ));
    second.stop().await;
    link_replica.shut_down(peer).await;
}

#[tokio::test]
async fn dispatch_without_a_login_spends_the_waiting_message_on_a_failed_log_entry() {
    let db = Harness::new().unwrap();
    let (_relay, mut inbound) = notices(&db).await;
    let session = waiting(&db);
    let api = HttpApi::start_with_turns(&db, 100, false).await;
    let events = session_events(&db, &mut inbound, session, |events, _| {
        events
            .iter()
            .any(|event| matches!(event.kind, SessionEventKind::TurnEnd(_)))
    })
    .await;
    let kinds = events.iter().map(|event| &event.kind).collect::<Vec<_>>();
    let [
        SessionEventKind::Message { message_id, .. },
        SessionEventKind::Turn(turn),
        SessionEventKind::TurnEnd(end),
    ] = kinds.as_slice()
    else {
        unreachable!("unexpected failed turn sequence: {kinds:?}")
    };
    assert_eq!(turn.message_ids, [*message_id]);
    assert_eq!(end.turn_id, turn.turn_id.to_string());
    assert_eq!(end.state, TurnEndState::Failed);
    assert_eq!(
        end.error.as_ref().map(|error| error.code.as_str()),
        Some("login-required")
    );
    let exists = db.transaction(|q| q.agent_turn_payer(turn.turn_id));
    assert_eq!(exists, None);
    assert!(
        db.transaction(|q| q.waiting_agent_session_messages(session.id))
            .is_empty()
    );
    assert!(
        db.transaction(|q| q.waiting_agent_runner_commands(SANDBOX))
            .is_empty()
    );
    api.stop().await;
}
