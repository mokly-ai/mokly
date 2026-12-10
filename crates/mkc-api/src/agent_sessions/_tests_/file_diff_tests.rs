//! REST admission for a file diff, with the real receipt store and link listener.

use axum::body::Body;
use axum::http::{Method, header};
use chrono::{DateTime, TimeDelta, Utc};
use mkc_store_interface::agent_sandboxes::BranchSandboxState;
use mkc_store_interface::agent_session_events::TurnEndCause;
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::agent_turns::runtime::project_receipts;

use super::fixture_records::{id, now};
use super::support::{Fixture, PROJECT, Reader, get, request, sessions};
use super::turn_receipt_support::{RUNNER, ReceiptFeed};
use super::turn_stop_support::{TurnPasses, assert_end, seed_turn, write};

#[tokio::test]
async fn file_diff_hides_inaccessible_sessions_turns_and_files() {
    let fixture = Fixture::new().expect("diff read test requires Postgres");
    let session = fixture.start(Reader::Owner).await;
    let other = fixture
        .add_session(Reader::Owner, &session, "A separate turn")
        .await;
    let turn = ended_turn(&fixture, &session).await;
    let unfinished = seed_turn(&fixture, &session, 42, now() + TimeDelta::hours(1), None);
    let member = Some(Reader::Member);
    for (case, reader, session, turn, index) in [
        ("no cookie", None, turn.session_id, turn.id, "0"),
        (
            "outsider",
            Some(Reader::Outsider),
            turn.session_id,
            turn.id,
            "0",
        ),
        ("unknown session", member, Uuid::nil(), turn.id, "0"),
        (
            "another session's turn",
            member,
            id(&other["id"]),
            turn.id,
            "0",
        ),
        (
            "no stored end",
            member,
            unfinished.session_id,
            unfinished.id,
            "0",
        ),
        (
            "index past the report",
            member,
            turn.session_id,
            turn.id,
            "1",
        ),
    ] {
        let (status, error) = fixture
            .exchange(get(reader, &diff_path(session, turn, index)))
            .await;
        assert_eq!(
            (status, &error["error"]["reason"]),
            (404, &json!("not-found")),
            "{case}"
        );
    }
}

#[tokio::test]
async fn file_diff_rejects_invalid_indexes_and_extra_input() {
    let fixture = Fixture::new().expect("diff read test requires Postgres");
    let session = fixture.start(Reader::Owner).await;
    let turn = ended_turn(&fixture, &session).await;
    let member = Some(Reader::Member);
    let route = |index| diff_path(turn.session_id, turn.id, index);
    let cases = [
        ("signed index", get(member, &route("+0"))),
        (
            "index above the bound",
            get(member, &route("9007199254740992")),
        ),
        ("query", get(member, &format!("{}?extra=1", route("0")))),
        (
            "body",
            request(Method::GET, member, &route("0"), false)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from("{}"))
                .unwrap(),
        ),
    ];
    let expected = cases
        .each_ref()
        .map(|(case, _)| (*case, 400, json!("validation-failed")));
    let mut actual = Vec::with_capacity(cases.len());
    for (case, input) in cases {
        let (status, error) = fixture.exchange(input).await;
        actual.push((case, status, error["error"]["reason"].clone()));
    }
    assert_eq!(actual, expected);
}

#[tokio::test]
async fn file_diff_reports_the_sandbox_refusal_to_a_reviewer() {
    let fixture = Fixture::new().expect("diff read test requires Postgres");
    let session = fixture.start(Reader::Owner).await;
    let turn = ended_turn(&fixture, &session).await;
    let path = diff_path(turn.session_id, turn.id, "0");
    let read = || get(Some(Reader::Reviewer), &path);

    let absent = fixture.exchange(read()).await;
    let branch = id(&session["agentBranchId"]);
    insert_offline_link(&fixture, &session, &turn);
    let offline = fixture.exchange(read()).await;
    fixture.pause_sandbox(branch);
    let paused = fixture.exchange(read()).await;
    fixture.lose_sandbox(branch);
    let lost = fixture.exchange(read()).await;
    fixture
        .add_session(Reader::Owner, &session, "Start a new sandbox")
        .await;
    let replacement = fixture.sandbox(branch).unwrap();
    assert_ne!(replacement.id, turn.sandbox_id);
    assert_eq!(replacement.state, BranchSandboxState::Starting);
    let (status, answer) = fixture.exchange(read()).await;

    let reasons = [absent, offline, paused, lost].map(|(status, answer)| {
        (
            status,
            answer["error"]["reason"].as_str().unwrap().to_owned(),
        )
    });
    assert_eq!(
        reasons,
        [
            (503, "agent-runner-unavailable".into()),
            (503, "agent-runner-unavailable".into()),
            (400, "agent-sandbox-paused".into()),
            (400, "agent-sandbox-lost".into()),
        ]
    );
    assert_eq!(
        (
            status,
            &answer["error"]["reason"],
            &answer["error"]["message"]
        ),
        (
            400,
            &json!("agent-sandbox-lost"),
            &json!("The sandbox that ran this turn has ended.")
        ),
        "the old turn after the branch starts a replacement sandbox"
    );
}

#[tokio::test]
async fn file_diff_hides_files_from_a_late_completion_after_expiry() {
    let fixture = Fixture::new().expect("diff read test requires Postgres");
    let session = fixture.start(Reader::Owner).await;
    fixture.finish_sandbox_starts();
    let expires_at = now() + TimeDelta::hours(1);
    let turn = seed_turn(&fixture, &session, 41, expires_at, None);
    TurnPasses::new(&fixture, expires_at).time_limits(&fixture);

    project_completion(&fixture, &turn, expires_at + TimeDelta::seconds(1)).await;
    assert_end(
        &fixture,
        &turn,
        expires_at,
        3_600_000,
        TurnEndCause::TimeLimit,
        &[],
    );

    let path = diff_path(turn.session_id, turn.id, "0");
    let (status, answer) = fixture.exchange(get(Some(Reader::Reviewer), &path)).await;
    assert_eq!(
        (status, &answer["error"]["reason"]),
        (404, &json!("not-found"))
    );
}

fn diff_path(session: Uuid, turn: Uuid, index: &str) -> String {
    format!(
        "{}/{session}/turns/{turn}/files/{index}/diff",
        sessions(PROJECT)
    )
}

async fn ended_turn(fixture: &Fixture, session: &Value) -> NewAgentTurn {
    fixture.finish_sandbox_starts();
    let turn = seed_turn(fixture, session, 41, now() + TimeDelta::hours(1), None);
    project_completion(fixture, &turn, now()).await;
    turn
}

async fn project_completion(fixture: &Fixture, turn: &NewAgentTurn, at: DateTime<Utc>) {
    let mut feed = ReceiptFeed::open(fixture, turn.sandbox_id, turn.session_id, turn.id).await;
    feed.confirm(json!({
        "type": "turn.completed", "threadId": turn.session_id, "turnId": turn.id,
        "state": "finished", "durationMs": 1, "userMessageIds": [], "omittedFileCount": 0,
        "files": [{ "rootId": "repo", "path": "src/real.ts", "displayPath": "src/masked.ts",
                    "change": "modified", "added": 1, "removed": 0 }]
    }))
    .await;
    project_receipts(fixture.store.as_ref(), RUNNER.as_bytes(), at).unwrap();
}

fn insert_offline_link(fixture: &Fixture, session: &Value, turn: &NewAgentTurn) {
    write(fixture, |queries| {
        queries.insert_connect_link(&ConnectLink {
            id: Uuid::from_u128(43),
            sandbox_id: turn.sandbox_id,
            project_id: PROJECT,
            branch: session["branch"].as_str().unwrap().into(),
            token_hash: "a".repeat(64),
            link_version: 1,
            mokly_version: "1.2.3".into(),
            platform: ConnectPlatform::Linux,
            machine_label: "Fixture".into(),
            checkout_id: "0123456789abcdef".into(),
            head_sha: "a".repeat(40),
            checkout_branch: None,
            created_at: now(),
        })
    });
}
