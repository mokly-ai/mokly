//! File diff reads through the holder and through a second replica.

use mkc_store_interface::agent_sessions::SessionEventKind;
use reqwest::StatusCode;
use runner_protocol::commands::BuiltinCommand;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::files::reads::{DiffContent, FileDiffOutcome, FileError};
use runner_protocol::ids::RootId;
use runner_protocol::wire::Count;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::application_fixture::{HttpApi, assert_failure};
use crate::fixture::{Harness, SANDBOX};
use crate::machine_fixture::wait_link;

use super::file_diff_fixture::{file, get_diff, seed_stored_end, signed_in_member};
use super::turn_projection_fixture::{connect, notices, open_turn, runner, session_events};

const REAL_PATH: &str = "src/real-note.ts";
const SECOND_PATH: &str = "src/second-note.ts";
const PATCH: &str = "Binary files differ\n";

#[tokio::test]
async fn file_diff_returns_display_copies_and_file_failures_across_replicas() {
    let db = Harness::new().unwrap();
    let session = signed_in_member(&db);
    let (_relay, mut inbound) = notices(&db).await;
    let holder = HttpApi::start_with_turns(&db, 100, true).await;
    let grant = holder.seed_grant(&db, SANDBOX, 73);
    let mut peer = connect(&holder, &grant).await;
    let mut runner = runner(&db);
    runner.hello.roots.push(RootId::new("notes").unwrap());
    let diff = DiffContent {
        path: REAL_PATH.into(),
        display_path: Some("src/[redacted]-note.ts".into()),
        base_branch: Some("internal-base".into()),
        display_base_branch: Some("[redacted]-base".into()),
        old_content: Some("old".into()),
        new_content: Some("new".into()),
        patch: PATCH.into(),
        binary: true,
    };
    runner.diff = Some(FileDiffOutcome::Success {
        ok: Default::default(),
        diff: diff.clone(),
    });
    let (mut channel, turn) = open_turn(&mut runner, &mut peer).await;
    let mut completed = runner.finish_running(&turn.turn_id);
    completed.files = vec![file("repo", REAL_PATH), file("notes", SECOND_PATH)];
    runner
        .emit(&channel, BuiltinEvent::TurnCompleted(completed))
        .await;
    runner
        .wait_for_confirmation(&mut channel, 5, "stored turn end")
        .await;
    let turn_id = Uuid::parse_str(turn.turn_id.as_str()).unwrap();
    session_events(&db, &mut inbound, session, |events, _| {
        events.iter().any(
            |event| matches!(&event.kind, SessionEventKind::TurnEnd(end) if end.thread.is_none()),
        )
    })
    .await;
    let reader = HttpApi::start_with_turns(&db, 200, false).await;

    let ((), response) = tokio::join!(
        runner.wait_for_commands(&mut channel, 2, "file diff command"),
        get_diff(&reader, session.id, turn_id, 0),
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

    runner.diff = Some(FileDiffOutcome::Success {
        ok: Default::default(),
        diff: DiffContent {
            path: SECOND_PATH.into(),
            ..diff
        },
    });
    let ((), response) = tokio::join!(
        runner.wait_for_commands(&mut channel, 3, "file diff command for index one"),
        get_diff(&holder, session.id, turn_id, 1),
    );
    let Some(BuiltinCommand::FileDiff(sent)) = channel.commands.last() else {
        unreachable!("expected a file diff command for index one");
    };
    assert_eq!(
        (response.status(), sent.root_id.as_str(), sent.path.as_str()),
        (StatusCode::OK, "notes", SECOND_PATH),
        "index one on the holder"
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
            json!({"result": "file-too-large"}),
        ),
    ] {
        runner.diff = Some(FileDiffOutcome::Failure {
            ok: Default::default(),
            error,
        });
        let command_count = channel.commands.len() + 1;
        let ((), response) = tokio::join!(
            runner.wait_for_commands(&mut channel, command_count, "file diff command"),
            get_diff(&reader, session.id, turn_id, 0),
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

    let response = get_diff(&reader, session.id, turn, 0).await;
    assert_failure(
        response,
        StatusCode::SERVICE_UNAVAILABLE,
        "agent-runner-unavailable",
    )
    .await;

    reader.stop().await;
    holder.stop().await;
}
