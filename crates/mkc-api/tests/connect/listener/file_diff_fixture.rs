//! File diff requests and durable turn fixtures.

use std::time::Duration;

use chrono::TimeDelta;
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Text};
use mkc_auth::runtime::hash;
use mkc_store_interface::agent_session_events::{self, TurnEndEvent, TurnFile, TurnFileChange};
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::session;
use reqwest::{Client, Response, header};
use runner_protocol::envelope::{EventEnvelope, EventHeader};
use runner_protocol::events::BuiltinEvent;
use runner_protocol::files::reports::{ChangeKind, ChangedFile, TurnChangedFile};
use runner_protocol::ids::{RootId, StreamId, ThreadId, TurnId};
use runner_protocol::turn_events::{TurnCompleted, TurnContext, TurnEndState};
use runner_protocol::wire::{Count, PositiveCount, Timestamp};
use runner_receiver::{EventDelivery, RunnerState, StoredEvent, StoredReceipt};
use uuid::Uuid;

use crate::application_fixture::HttpApi;
use crate::fixture::{Harness, PROJECT, SANDBOX, now};

use super::turn_projection_fixture::{Session, waiting};

const CREDENTIAL: &str = "955bafa25df6eb246144b61d365adebb61e3681b7d646664d41ba1e1d9e7abe04";
const DISPLAY_PATH: &str = "src/[redacted]-note.ts";

#[derive(QueryableByName)]
struct ReceiptId {
    #[diesel(sql_type = BigInt)]
    id: i64,
}

pub(super) async fn get_diff(api: &HttpApi, session: Uuid, turn: Uuid, index: usize) -> Response {
    let route = format!(
        "/v1/projects/{}/agent-sessions/{session}/turns/{turn}/files/{index}/diff",
        PROJECT.0
    );
    Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(30))
        .build()
        .unwrap()
        .get(format!("{}{route}", api.origin))
        .header(header::COOKIE, format!("mkc_session={CREDENTIAL}"))
        .send()
        .await
        .unwrap()
}

pub(super) fn signed_in_member(db: &Harness) -> Session {
    let session = waiting(db);
    db.transaction(|queries| {
        let session = queries.agent_session(PROJECT, session.id)?.unwrap();
        queries.insert_session(&session::Session {
            token_hash: hash(CREDENTIAL),
            user_id: session.start.starter.id,
            csrf_token: "diff-test".into(),
            created_at: now(),
            expires_at: now() + TimeDelta::hours(1),
            last_seen_at: now(),
        })
    });
    session
}

pub(super) fn file(root: &str, path: &str) -> TurnChangedFile {
    TurnChangedFile {
        root_id: RootId::new(root).unwrap(),
        file: ChangedFile {
            path: path.into(),
            previous_path: None,
            display_path: Some(DISPLAY_PATH.into()),
            previous_display_path: None,
            change: ChangeKind::Modified,
            added: Count::new(1).unwrap(),
            removed: Count::new(1).unwrap(),
        },
    }
}

pub(super) fn seed_stored_end(db: &Harness, session: Uuid) -> Uuid {
    let turn = Uuid::from_u128(500);
    let runner: &[u8] = b"fixture-receipts";
    let mut connection = db.connection();
    let stream = StreamId::new("old-turn-stream").unwrap();
    let context = TurnContext {
        thread_id: ThreadId::new(session.to_string()).unwrap(),
        turn_id: TurnId::new(turn.to_string()).unwrap(),
    };
    let receipt = StoredReceipt {
        stream_id: stream.clone(),
        event_number: PositiveCount::ONE,
        delivery: Some(EventDelivery {
            event: StoredEvent::Builtin(EventEnvelope {
                header: EventHeader {
                    stream_id: stream.clone(),
                    event_number: PositiveCount::ONE,
                    occurred_at: Timestamp::from_millis(0).unwrap(),
                },
                event: BuiltinEvent::TurnCompleted(TurnCompleted {
                    turn: context.clone(),
                    state: TurnEndState::Finished,
                    duration_ms: Count::ZERO,
                    files: vec![file("repo", "src/real-note.ts")],
                    omitted_file_count: Count::ZERO,
                    user_message_ids: Vec::new(),
                    files_unavailable: None,
                    end_reason: None,
                }),
            }),
            ended_turn: Some(context),
        }),
    };
    diesel::sql_query(
        "INSERT INTO agent_runner_states(runner_id, state, sandbox_id) VALUES ($1, $2::json, $3)",
    )
    .bind::<Bytea, _>(runner)
    .bind::<Text, _>(serde_json::to_string(&RunnerState::default()).unwrap())
    .bind::<sql_types::Uuid, _>(SANDBOX)
    .execute(&mut connection)
    .unwrap();
    let stored = diesel::sql_query(
        "INSERT INTO agent_runner_receipts (runner_id, stream_id, event_number, receipt)
         VALUES ($1, $2, $3, $4::json)
         RETURNING id",
    )
    .bind::<Bytea, _>(runner)
    .bind::<Bytea, _>(stream.as_str().as_bytes())
    .bind::<BigInt, _>(1_i64)
    .bind::<Text, _>(serde_json::to_string(&receipt).unwrap())
    .get_result::<ReceiptId>(&mut connection)
    .unwrap();
    publish_end(db, session, turn, runner, stored.id);
    turn
}

fn publish_end(db: &Harness, session: Uuid, turn: Uuid, runner: &[u8], receipt_id: i64) {
    db.transaction(|queries| {
        assert_eq!(
            queries.drop_waiting_agent_session_messages(session, now())?,
            1
        );
        queries.insert_agent_turn(&NewAgentTurn {
            id: turn,
            session_id: session,
            sandbox_id: SANDBOX,
            model: Default::default(),
            effort: Default::default(),
            stop_cause: None,
            login_id: "diff-test".into(),
            token_digest: "diff-test".into(),
            started_at: now(),
            expires_at: now() + TimeDelta::hours(1),
            github_grant_id: None,
        })?;
        let ended = queries.end_agent_turn(turn, now())?.unwrap();
        assert_eq!(ended.session_id, session);
        queries.append_agent_session_event(
            session,
            now(),
            &SessionEventKind::TurnEnd(TurnEndEvent {
                turn_id: turn.to_string(),
                thread: None,
                state: agent_session_events::TurnEndState::Finished,
                cause: None,
                duration_ms: 0,
                files: vec![TurnFile {
                    path: DISPLAY_PATH.into(),
                    previous_path: None,
                    change: TurnFileChange::Modified,
                    added: 1,
                    removed: 1,
                }],
                omitted_file_count: 0,
                files_unavailable: false,
                error: None,
                end_reason: None,
            }),
        )?;
        queries.record_agent_turn_end_receipt(turn, runner, receipt_id)
    });
}
