//! File diff reads through the replica that does not hold the runner's link.

use std::time::Duration;

use chrono::TimeDelta;
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Text};
use mkc_auth::runtime::hash;
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::session;
use reqwest::{Client, Response, StatusCode, header};
use runner_protocol::commands::BuiltinCommand;
use runner_protocol::envelope::{EventEnvelope, EventHeader};
use runner_protocol::events::BuiltinEvent;
use runner_protocol::files::reads::{DiffContent, FileDiffOutcome, FileError};
use runner_protocol::files::reports::{ChangeKind, ChangedFile, TurnChangedFile};
use runner_protocol::ids::{RootId, StreamId, ThreadId, TurnId};
use runner_protocol::turn_events::{TurnCompleted, TurnContext, TurnEndState};
use runner_protocol::wire::{Count, PositiveCount, Timestamp};
use runner_receiver::{EventDelivery, RunnerState, StoredEvent, StoredReceipt};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::application_fixture::{HttpApi, assert_failure};
use crate::fixture::{Harness, PROJECT, SANDBOX, now};
use crate::machine_fixture::wait_link;

use super::turn_projection_fixture::{Session, connect, open_turn, runner, waiting};

const CREDENTIAL: &str = "955bafa25df6eb246144b61d365adebb61e3681b7d646664d41ba1e1d9e7abe04";
const REAL_PATH: &str = "src/real-note.ts";
const PATCH: &str = "Binary files differ\n";

#[tokio::test]
async fn file_diff_returns_display_copies_and_file_failures_across_replicas() {
    let db = Harness::new().unwrap();
    let session = signed_in_member(&db);
    let holder = HttpApi::start_with_turns(&db, 100, true).await;
    let grant = holder.seed_grant(&db, SANDBOX, 73);
    let mut peer = connect(&holder, &grant).await;
    let mut runner = runner(&db);
    runner.diff = Some(FileDiffOutcome::Success {
        ok: Default::default(),
        diff: DiffContent {
            path: REAL_PATH.into(),
            display_path: Some("src/[redacted]-note.ts".into()),
            base_branch: Some("internal-base".into()),
            display_base_branch: Some("[redacted]-base".into()),
            old_content: Some("old".into()),
            new_content: Some("new".into()),
            patch: PATCH.into(),
            binary: true,
        },
    });
    let (mut channel, turn) = open_turn(&mut runner, &mut peer).await;
    let mut completed = runner.finish_running(&turn.turn_id);
    completed.files = vec![file()];
    runner
        .emit(&channel, BuiltinEvent::TurnCompleted(completed))
        .await;
    runner
        .wait_for_confirmation(&mut channel, 5, "stored turn end")
        .await;
    let turn_id = Uuid::parse_str(turn.turn_id.as_str()).unwrap();
    let reader = HttpApi::start_with_turns(&db, 200, false).await;

    let ((), response) = tokio::join!(
        runner.wait_for_commands(&mut channel, 2, "file diff command"),
        get_diff(&reader, session.id, turn_id),
    );
    let Some(BuiltinCommand::FileDiff(sent)) = channel.commands.last() else {
        unreachable!("expected a file diff command");
    };
    let status = response.status();
    let body: Value = response.json().await.unwrap();
    assert_eq!(
        (
            sent.root_id.as_str(),
            sent.path.as_str(),
            sent.base_branch.as_deref(),
            status,
            body
        ),
        (
            "repo",
            REAL_PATH,
            None,
            StatusCode::OK,
            json!({
                "result": "diff", "path": "src/[redacted]-note.ts", "baseBranch": "[redacted]-base",
                "patch": PATCH, "binary": true
            })
        ),
    );

    for (error, expected) in [
        (
            FileError::NotFound {
                message: "The runner could not find the file".into(),
            },
            json!({"result": "file-not-found"}),
        ),
        (
            FileError::Unavailable {
                message: "The runner could not read the diff".into(),
            },
            json!({"result": "file-unavailable"}),
        ),
        (
            FileError::TooLarge {
                message: "The runner's byte limit was exceeded".into(),
                size_bytes: Count::new(613).unwrap(),
                limit_bytes: Count::new(256).unwrap(),
            },
            json!({"result": "file-too-large", "sizeBytes": 613, "limitBytes": 256}),
        ),
    ] {
        runner.diff = Some(FileDiffOutcome::Failure {
            ok: Default::default(),
            error,
        });
        let command_count = channel.commands.len() + 1;
        let ((), response) = tokio::join!(
            runner.wait_for_commands(&mut channel, command_count, "file diff command"),
            get_diff(&reader, session.id, turn_id),
        );
        let status = response.status();
        let body: Value = response.json().await.unwrap();
        let case = expected["result"].as_str().unwrap();
        assert_eq!((status, &body), (StatusCode::OK, &expected), "{case}");
    }

    reader.stop().await;
    holder.stop().await;
}

#[tokio::test]
async fn file_diff_reports_an_offline_runner_on_the_holding_replica() {
    let db = Harness::new().unwrap();
    let session = signed_in_member(&db);
    let turn = seed_stored_end(&db, session.id);
    let holder = HttpApi::start_with_turns(&db, 100, false).await;
    let reader = HttpApi::start_with_turns(&db, 200, false).await;
    let grant = holder.seed_grant(&db, SANDBOX, 73);
    let _peer = connect(&holder, &grant).await;
    let link = wait_link(&db, SANDBOX, "the holder's online link", |link| link.online).await;
    assert_eq!(link.replica_id, Some(Uuid::from_u128(100)));

    let response = get_diff(&reader, session.id, turn).await;
    assert_failure(
        response,
        StatusCode::SERVICE_UNAVAILABLE,
        "agent-runner-unavailable",
    )
    .await;

    reader.stop().await;
    holder.stop().await;
}

async fn get_diff(api: &HttpApi, session: Uuid, turn: Uuid) -> Response {
    let route = format!(
        "/v1/projects/{}/agent-sessions/{session}/turns/{turn}/files/0/diff",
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

fn signed_in_member(db: &Harness) -> Session {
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

fn file() -> TurnChangedFile {
    TurnChangedFile {
        root_id: RootId::new("repo").unwrap(),
        file: ChangedFile {
            path: REAL_PATH.into(),
            previous_path: None,
            display_path: Some("src/[redacted]-note.ts".into()),
            previous_display_path: None,
            change: ChangeKind::Modified,
            added: Count::new(1).unwrap(),
            removed: Count::new(1).unwrap(),
        },
    }
}

fn seed_stored_end(db: &Harness, session: Uuid) -> Uuid {
    let turn = Uuid::from_u128(500);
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
        Ok(())
    });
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
                    files: vec![file()],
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
    diesel::sql_query("INSERT INTO agent_runner_receipts(runner_id, stream_id, event_number, receipt, ended_turn_id) VALUES ($1, $2, $3, $4::json, $5)")
        .bind::<Bytea, _>(runner)
        .bind::<Bytea, _>(stream.as_str().as_bytes())
        .bind::<BigInt, _>(1_i64)
        .bind::<Text, _>(serde_json::to_string(&receipt).unwrap())
        .bind::<sql_types::Uuid, _>(turn)
        .execute(&mut connection).unwrap();
    turn
}
