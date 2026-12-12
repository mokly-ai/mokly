//! The first end of a turn deletes the waiting runner commands of that turn with its receipt.

use diesel::connection::SimpleConnection;
use runner_receiver::protocol::events::BuiltinEvent;
use runner_receiver::protocol::ids::{StreamId, ThreadId, TurnId};
use runner_receiver::protocol::turn_events::{TurnCompleted, TurnContext, TurnEndState};
use runner_receiver::protocol::wire::Count;
use runner_receiver::{CommandPreparation, Error, Received, StoreError, ThreadCommand};

use super::support::{Fixture, OTHER_SANDBOX, SANDBOX};
use super::transport::{attach, confirm, send};

#[tokio::test]
async fn the_first_end_of_a_turn_deletes_the_turns_waiting_commands_in_its_transaction() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let stream = StreamId::new("turn-end").unwrap();
    let turn = TurnContext {
        thread_id: ThreadId::new("thread").unwrap(),
        turn_id: TurnId::new("turn-1").unwrap(),
    };
    fixture.queue(SANDBOX, "command-1", "turn-1");
    fixture.queue(SANDBOX, "command-2", "turn-2");
    fixture.queue(SANDBOX, "command-3", "turn-1");
    fixture.queue(OTHER_SANDBOX, "command-4", "turn-1");
    let store = fixture.connect();
    let command = ThreadCommand {
        thread_id: turn.thread_id.clone(),
        register_turn: Some(turn.turn_id.clone()),
        check_turn_only: false,
        notice_ids: Vec::new(),
    };
    assert!(matches!(
        store
            .prepare_command(&fixture.runner, &stream, &command)
            .await,
        Ok(CommandPreparation::Ready { .. })
    ));
    let end = BuiltinEvent::TurnCompleted(TurnCompleted {
        turn,
        state: TurnEndState::Finished,
        duration_ms: Count::new(1).unwrap(),
        files: Vec::new(),
        omitted_file_count: Count::ZERO,
        user_message_ids: Vec::new(),
        files_unavailable: None,
        end_reason: None,
    });

    let mut db = fixture.connection();
    db.batch_execute(
        "CREATE FUNCTION reject_command_delete() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
             RAISE EXCEPTION 'test runner command delete failure';
         END;
         $$;
         CREATE TRIGGER reject_command_delete
             BEFORE DELETE ON agent_runner_commands FOR EACH ROW
             EXECUTE FUNCTION reject_command_delete();",
    )
    .unwrap();
    let (mut backend, client) = attach(store.clone(), &fixture.runner, &stream).await;
    send(client.as_ref(), &stream, 1, end.clone()).await;
    assert_eq!(
        backend.next().await.unwrap().err(),
        Some(Error::Store(StoreError))
    );
    assert_eq!(fixture.receipts(&stream).len(), 0);
    assert_eq!(
        fixture.waiting(SANDBOX),
        ["command-1", "command-2", "command-3"]
    );

    db.batch_execute("DROP TRIGGER reject_command_delete ON agent_runner_commands")
        .unwrap();
    let (mut backend, client) = attach(store, &fixture.runner, &stream).await;
    send(client.as_ref(), &stream, 1, end).await;
    assert!(matches!(backend.next().await, Some(Ok(Received::Event(_)))));
    confirm(client.as_ref(), 1).await;
    assert_eq!(fixture.receipts(&stream).len(), 1);
    assert_eq!(fixture.waiting(SANDBOX), ["command-2"]);
    assert_eq!(fixture.waiting(OTHER_SANDBOX), ["command-4"]);
}
