//! A turn survives the shutdown of its link's API replica.

use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::Text;
use mkc_api::agent_runners::TurnRunnerCommand;
use mkc_db::schema::agent_runner::agent_runner_receipts;
use runner_protocol::commands::BuiltinCommand;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::ids::CommandId;
use runner_protocol::turn_events::{TurnContext, TurnEndState};
use runner_protocol::turns::TurnControl;
use runner_receiver::{StoredEvent, StoredReceipt};
use uuid::Uuid;

use crate::fixture::Harness;
use crate::machine_fixture::{board, guarded, wait_link};
use crate::record_fixture::branch_of;

use super::fixture::{OTHER_REPLICA, REPLICA};
use super::runner_fixture::Runner;
use super::runner_replica_fixture::RunnerReplica;
use super::runner_turns::turn_command;

#[tokio::test]
async fn turn_keeps_each_event_once_and_one_end_across_a_replica_restart() {
    let database = Harness::new().unwrap();
    let sandbox = Uuid::now_v7();
    let branch = branch_of(sandbox);
    let first = RunnerReplica::start(&database, REPLICA).await;
    let second = RunnerReplica::start(&database, OTHER_REPLICA).await;
    let grant = first.server.exchange(&database, sandbox, 62);
    let link = database
        .stored_links()
        .into_iter()
        .find(|link| link.sandbox_id == sandbox)
        .unwrap();
    let mut runner = Runner::new(&link.checkout_id);
    let start = Box::new(turn_command());
    let turn = TurnContext {
        thread_id: start.thread_id.clone(),
        turn_id: start.turn_id.clone(),
    };
    let stop = TurnControl {
        command_id: CommandId::new("stop-turn").unwrap(),
        thread_id: turn.thread_id.clone(),
        turn_id: turn.turn_id.clone(),
    };
    let queue_from_second = |command: TurnRunnerCommand| {
        database.transaction(|queries| second.commands.queue(queries, sandbox, command.clone()))
    };

    {
        let mut peer = first.server.connect(&grant, board(&branch)).await;
        wait_link(&database, sandbox, "link held by replica A", |row| {
            row.online && row.replica_id == Some(REPLICA) && row.link_id == link.id
        })
        .await;
        let mut channel = runner.open(&mut peer).await;
        guarded(first.queue_read.notified()).await;
        assert!(queue_from_second(TurnRunnerCommand::Turn(start.clone())));
        runner
            .wait_for_confirmation(
                &mut channel,
                4,
                "replica A to send the turn and confirm its start and two deltas",
            )
            .await;

        guarded(runner.delta(&channel, &turn.turn_id, "before shutdown")).await;
        first.shut_down(peer).await;
        assert_eq!(channel.commands, [BuiltinCommand::Turn(start.clone())]);
    }

    wait_link(
        &database,
        sandbox,
        "link offline after replica A shuts down",
        |row| !row.online && row.replica_id.is_none() && row.link_id == link.id,
    )
    .await;
    assert!(queue_from_second(TurnRunnerCommand::Stop(stop.clone())));

    let mut peer = second.server.connect(&grant, board(&branch)).await;
    wait_link(&database, sandbox, "same link held by replica B", |row| {
        row.online && row.replica_id == Some(OTHER_REPLICA) && row.link_id == link.id
    })
    .await;
    let mut channel = runner.open(&mut peer).await;
    runner
        .wait_for_commands(
            &mut channel,
            2,
            "replica B to replay the turn and send the queued Stop",
        )
        .await;
    runner.finish_stopped_turn(&channel, &turn.turn_id).await;
    runner
        .wait_for_confirmation(
            &mut channel,
            7,
            "replica B to send the queued stop and confirm the turn end",
        )
        .await;

    let received = &channel.commands;
    let expected_turn = BuiltinCommand::Turn(start);
    let expected_stop = BuiltinCommand::Stop(stop.clone());
    assert!(
        *received == [expected_turn.clone(), expected_stop.clone()]
            || *received == [expected_stop, expected_turn],
        "expected the replayed turn and Stop on replica B: {received:?}"
    );
    let admitted: Vec<_> = channel
        .stop_cancels
        .iter()
        .map(|cancel| &cancel.stop)
        .collect();
    assert_eq!(admitted, [&stop], "replica B must use Stop admission");
    assert_receipts(&database, &runner, &turn);
    let waiting = database.transaction(|queries| queries.waiting_agent_runner_commands(sandbox));
    let waiting_ids: Vec<_> = waiting
        .into_iter()
        .map(|command| command.command_id)
        .collect();
    assert_eq!(
        waiting_ids,
        Vec::<String>::new(),
        "waiting commands after the turn ended"
    );

    second.shut_down(peer).await;
}

fn assert_receipts(database: &Harness, runner: &Runner, turn: &TurnContext) {
    let receipts = read_receipts(database, runner);
    let last_event = runner.journal.last_event();
    let numbers: Vec<_> = receipts
        .iter()
        .map(|receipt| receipt.event_number.get())
        .collect();
    assert_eq!(
        numbers,
        (1..=last_event).collect::<Vec<_>>(),
        "one stored receipt for every event"
    );
    assert_eq!(
        runner.journal.confirmed, last_event,
        "the last event has a confirmation"
    );

    let deliveries: Vec<_> = receipts
        .iter()
        .filter_map(|receipt| receipt.delivery.as_ref())
        .collect();
    let ended: Vec<_> = deliveries
        .iter()
        .filter_map(|delivery| delivery.ended_turn.as_ref())
        .collect();
    assert_eq!(ended, [turn], "one receipt records the turn end");
    let stored_events: Vec<_> = deliveries
        .iter()
        .filter_map(|delivery| match &delivery.event {
            StoredEvent::Builtin(envelope) => Some(&envelope.event),
            _ => None,
        })
        .collect();
    assert_eq!(
        stored_events,
        runner.journal.emitted.iter().collect::<Vec<_>>(),
        "stored event payloads in order"
    );

    let starts: Vec<_> = runner
        .journal
        .emitted
        .iter()
        .filter_map(|event| match event {
            BuiltinEvent::TurnStarted(start) => Some(&start.turn),
            _ => None,
        })
        .collect();
    assert_eq!(starts, [turn], "the runner emitted one start for the turn");
    let ends: Vec<_> = runner
        .journal
        .emitted
        .iter()
        .filter_map(|event| match event {
            BuiltinEvent::TurnCompleted(end) => Some((&end.turn, Some(end.state))),
            BuiltinEvent::TurnFailed(end) => Some((&end.turn, None)),
            _ => None,
        })
        .collect();
    assert_eq!(
        ends,
        [(turn, Some(TurnEndState::Stopped))],
        "the runner emitted one stopped end for the turn"
    );
}

fn read_receipts(database: &Harness, runner: &Runner) -> Vec<StoredReceipt> {
    let stream = &runner.hello.stream_id;
    let rows = agent_runner_receipts::table
        .filter(agent_runner_receipts::runner_id.eq(runner.hello.runner_id.as_str().as_bytes()))
        .filter(agent_runner_receipts::stream_id.eq(stream.as_str().as_bytes()))
        .order(agent_runner_receipts::event_number.asc())
        .select((
            agent_runner_receipts::event_number,
            sql::<Text>("receipt::text"),
        ))
        .load::<(i64, String)>(&mut database.connection())
        .unwrap();
    rows.into_iter()
        .map(|(number, json)| {
            let receipt: StoredReceipt = serde_json::from_str(&json).unwrap();
            assert_eq!(receipt.event_number.get(), u64::try_from(number).unwrap());
            assert_eq!(&receipt.stream_id, stream);
            receipt
        })
        .collect()
}
