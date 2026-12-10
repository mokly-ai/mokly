//! The first end of a turn deletes the waiting runner commands of that turn with its receipt.

use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_db::schema::agent_runner::agent_runner_receipts;
use runner_receiver::protocol::events::BuiltinEvent;
use runner_receiver::protocol::ids::{StreamId, ThreadId, TurnId};
use runner_receiver::protocol::turn_events::{
    ThreadStarted, TurnCompleted, TurnContext, TurnEndState, TurnStarted,
};
use runner_receiver::protocol::turns::{Agent, AgentChoice, Effort};
use runner_receiver::protocol::wire::{Count, Timestamp};
use runner_receiver::{
    CommandPreparation, Error, Received, StoreError, StoredEvent, ThreadCommand,
};
use uuid::Uuid;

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

#[tokio::test]
async fn receipts_keep_long_turn_ids_and_index_only_canonical_uuids() {
    let fixture = Fixture::new().expect("receipt turn key test requires Postgres");
    let stream = StreamId::new("turn-end-keys").unwrap();
    let main_id = Uuid::from_u128(50);
    let main = TurnContext {
        thread_id: ThreadId::new("main-thread").unwrap(),
        turn_id: TurnId::new(main_id.to_string()).unwrap(),
    };
    let child_thread = ThreadId::new("child-thread").unwrap();
    let long_id = TurnId::new("child-id".repeat(512)).unwrap();
    let other_spelling = TurnId::new(main_id.simple().to_string()).unwrap();
    let store = fixture.connect();
    let ready = store
        .prepare_command(
            &fixture.runner,
            &stream,
            &ThreadCommand {
                thread_id: main.thread_id.clone(),
                register_turn: Some(main.turn_id.clone()),
                check_turn_only: false,
                notice_ids: Vec::new(),
            },
        )
        .await;
    assert!(matches!(ready, Ok(CommandPreparation::Ready { .. })));
    let (mut backend, client) = attach(store, &fixture.runner, &stream).await;
    let started = BuiltinEvent::ThreadStarted(ThreadStarted {
        thread_id: child_thread.clone(),
        parent_thread_id: main.thread_id.clone(),
        parent_turn_id: main.turn_id.clone(),
        agent: Agent::Claude,
        description: None,
    });
    let long = TurnContext {
        thread_id: child_thread.clone(),
        turn_id: long_id,
    };
    let noncanonical = TurnContext {
        thread_id: child_thread,
        turn_id: other_spelling,
    };
    let start = |turn| {
        BuiltinEvent::TurnStarted(TurnStarted {
            turn,
            choice: AgentChoice {
                agent: Agent::Claude,
                model: "sonnet".into(),
                effort: Effort::Low,
                fast: false,
            },
            message_ids: Vec::new(),
            started_at: Timestamp::from_millis(0).unwrap(),
        })
    };
    let end = |turn| {
        BuiltinEvent::TurnCompleted(TurnCompleted {
            turn,
            state: TurnEndState::Finished,
            duration_ms: Count::ZERO,
            files: Vec::new(),
            omitted_file_count: Count::ZERO,
            user_message_ids: Vec::new(),
            files_unavailable: None,
            end_reason: None,
        })
    };
    for (number, event) in [
        (1, started),
        (2, start(long.clone())),
        (3, end(long.clone())),
        (4, start(noncanonical.clone())),
        (5, end(noncanonical.clone())),
        (6, end(main.clone())),
    ] {
        let ((), received) = tokio::join!(
            send(client.as_ref(), &stream, number, event),
            backend.next()
        );
        assert!(
            matches!(received, Some(Ok(Received::Event(_)))),
            "event {number} was not stored"
        );
        confirm(client.as_ref(), number).await;
    }

    let keys = agent_runner_receipts::table
        .select(agent_runner_receipts::ended_turn_id)
        .order(agent_runner_receipts::event_number)
        .load::<Option<Uuid>>(&mut fixture.connection())
        .unwrap();
    assert_eq!(keys, [None, None, None, None, None, Some(main_id)]);
    let ends = fixture.receipts(&stream).into_iter().filter_map(|receipt| {
        let delivery = receipt.delivery?;
        let ended = delivery.ended_turn?;
        assert!(matches!(delivery.event, StoredEvent::Builtin(event) if event.event == end(ended.clone())));
        Some(ended)
    }).collect::<Vec<_>>();
    assert_eq!(ends, [long, noncanonical, main]);
}
