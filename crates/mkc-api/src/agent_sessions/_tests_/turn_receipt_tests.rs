//! Runner receipts that must survive automatic ends and stop requests.

use chrono::{DateTime, TimeDelta, Utc};
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use diesel::sql_types::Bool;
use mkc_agent_sandboxes::passes::service::SandboxPasses;
use mkc_db::schema::agent_sessions::agent_session_messages;
use mkc_store_interface::agent_sandboxes::BranchSandboxState;
use mkc_store_interface::agent_session_events::{
    TurnEndCause, TurnEndState, TurnFile, TurnFileChange,
};
use mkc_store_interface::agent_sessions::SessionEventKind;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::agent_turns::runtime::project_receipts;
use crate::api_transaction;

use super::fixture_records::{id, now};
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, action, get, one, post};
use super::turn_receipt_support::{RUNNER, ReceiptFeed, events};
use super::turn_stop_support::{TurnPasses, assert_end, ended, seed_turn};

fn finish(session: Uuid, turn: Uuid, used: &[Uuid], files: Value) -> Value {
    json!({
        "type": "turn.completed", "threadId": session, "turnId": turn,
        "state": "finished", "durationMs": 45, "files": files,
        "omittedFileCount": 0, "userMessageIds": used
    })
}

fn reply(session: Uuid, turn: Uuid, used: &[Uuid]) -> Value {
    json!({
        "type": "assistant.completed", "threadId": session, "turnId": turn,
        "messageId": "reply", "text": "I updated the file.", "userMessageIds": used
    })
}

#[tokio::test]
async fn a_minutes_pause_keeps_a_confirmed_reply_and_completed_files() {
    let fixture = Fixture::new().expect("turn receipt tests require Postgres");
    let session = fixture.start(Reader::Owner).await;
    fixture.finish_sandbox_starts();
    fixture.spend_free_minutes();
    let at = now() + TimeDelta::minutes(1);
    let turn = seed_turn(&fixture, &session, 10, at + TimeDelta::hours(1), None);
    let mut feed = ReceiptFeed::open(&fixture, turn.sandbox_id, turn.session_id, turn.id).await;
    feed.confirm(reply(turn.session_id, turn.id, &[])).await;
    feed.confirm(finish(
        turn.session_id,
        turn.id,
        &[],
        json!([{
            "rootId": "repo", "path": "src/index.ts", "change": "modified", "added": 1,
            "removed": 0
        }]),
    ))
    .await;
    assert_eq!(events(&fixture, turn.session_id), []);

    TurnPasses::new(&fixture, at)
        .sandboxes(&fixture)
        .run_once()
        .await;

    assert_eq!(
        fixture
            .sandbox(id(&session["agentBranchId"]))
            .unwrap()
            .state,
        BranchSandboxState::Paused
    );
    let log = events(&fixture, turn.session_id);
    let [
        SessionEventKind::Reply(reply),
        SessionEventKind::TurnEnd(end),
    ] = log.as_slice()
    else {
        unreachable!("expected the confirmed reply and runner end, got {log:?}");
    };
    assert_eq!(reply.text, "I updated the file.");
    assert_eq!(end.state, TurnEndState::Finished);
    assert_eq!(end.cause, None);
    assert_eq!(end.duration_ms, 45);
    assert!(!end.files_unavailable);
    assert_eq!(
        end.files,
        [TurnFile {
            path: "src/index.ts".into(),
            previous_path: None,
            change: TurnFileChange::Modified,
            added: 1,
            removed: 0,
        }]
    );
    assert_eq!(ended(&fixture, turn.id), (None, Some(at)));
}

#[derive(QueryableByName)]
struct ReplyAttempt {
    #[diesel(sql_type = Bool)]
    is_called: bool,
}

#[tokio::test]
async fn a_failed_receipt_projection_rolls_back_while_minutes_pause_and_charge() {
    let fixture = Fixture::new().expect("turn receipt tests require Postgres");
    let session = fixture.start(Reader::Owner).await;
    fixture.finish_sandbox_starts();
    fixture.spend_free_minutes();
    let at = now() + TimeDelta::minutes(1);
    let turn = seed_turn(&fixture, &session, 10, at + TimeDelta::hours(1), None);
    let mut feed = ReceiptFeed::open(&fixture, turn.sandbox_id, turn.session_id, turn.id).await;
    feed.confirm(json!({
        "type": "assistant.delta", "threadId": turn.session_id, "turnId": turn.id,
        "messageId": "reply", "text": "Partial reply"
    }))
    .await;
    feed.confirm(reply(turn.session_id, turn.id, &[])).await;
    fixture
        .connection()
        .batch_execute(
            "CREATE SEQUENCE fixture_reply_attempt;
         ALTER TABLE agent_session_events ADD CONSTRAINT fixture_rejects_reply
         CHECK (kind <> 'reply' OR nextval('fixture_reply_attempt') = 0)",
        )
        .unwrap();

    TurnPasses::new(&fixture, at)
        .sandboxes(&fixture)
        .run_once()
        .await;

    assert!(
        diesel::sql_query("SELECT is_called FROM fixture_reply_attempt")
            .get_result::<ReplyAttempt>(&mut fixture.connection())
            .unwrap()
            .is_called,
        "the paused transaction must attempt to project the confirmed reply"
    );
    assert_eq!(
        fixture
            .sandbox(id(&session["agentBranchId"]))
            .unwrap()
            .state,
        BranchSandboxState::Paused
    );
    let totals = api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read billed seconds",
        |queries| Ok(queries.agent_usage_totals(WORKSPACE, now(), at + TimeDelta::seconds(1))?),
    )
    .unwrap();
    assert_eq!(totals.seconds, 60);
    assert_end(&fixture, &turn, at, 60_000, TurnEndCause::Minutes, &[]);
    let pending = api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read pending receipts",
        |queries| Ok(queries.runner_receipts_after(RUNNER.as_bytes(), 0, 10)?),
    )
    .unwrap();
    assert_eq!(pending.len(), 2);
}

#[tokio::test]
async fn a_finished_turn_drops_the_unused_steer_after_stop() {
    let fixture = Fixture::new().expect("turn receipt tests require Postgres");
    let reader = Reader::Owner;
    let session = fixture.start(reader).await;
    let session_id = id(&session["id"]);
    let sandbox = fixture.sandbox(id(&session["agentBranchId"])).unwrap().id;
    fixture.finish_sandbox_starts();
    let path = one(PROJECT, &session);
    let send = format!("{path}/messages");
    fixture
        .response(post(reader, &send, json!({"body": "Start the work"})), 201)
        .await;
    let started = events(&fixture, session_id)
        .into_iter()
        .find_map(|event| match event {
            SessionEventKind::Turn(started) => Some(started),
            _ => None,
        })
        .unwrap();
    let mut feed = ReceiptFeed::open(&fixture, sandbox, session_id, started.turn_id).await;
    let steered = fixture
        .response(post(reader, &send, json!({"body": "Steer the work"})), 201)
        .await;
    fixture
        .response(action(reader, &format!("{path}/stop")), 204)
        .await;
    feed.confirm(finish(
        session_id,
        started.turn_id,
        &started.message_ids,
        json!([]),
    ))
    .await;
    project_receipts(fixture.store.as_ref(), RUNNER.as_bytes(), now()).unwrap();

    let read = fixture.response(get(Some(reader), &path), 200).await;
    assert_eq!(read["activity"], "idle");
    let steer = id(&steered["messageId"]);
    let dropped: Option<DateTime<Utc>> = agent_session_messages::table
        .find((session_id, steer))
        .select(agent_session_messages::dropped_at)
        .first(&mut fixture.connection())
        .unwrap();
    assert_eq!(dropped, Some(now()));
    let candidates = api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read dispatch candidates",
        |queries| Ok(queries.agent_dispatch_candidates(now())?),
    )
    .unwrap();
    assert_eq!(candidates, []);

    let next = fixture
        .response(post(reader, &send, json!({"body": "Start new work"})), 201)
        .await;
    let read = fixture.response(get(Some(reader), &path), 200).await;
    assert_eq!(read["activity"], "running");
    let later = events(&fixture, session_id)
        .into_iter()
        .filter_map(|kind| match kind {
            SessionEventKind::Turn(turn) if turn.turn_id != started.turn_id => {
                Some(turn.message_ids)
            }
            _ => None,
        })
        .collect::<Vec<_>>();
    assert_eq!(later, [vec![id(&next["messageId"])]]);
}
