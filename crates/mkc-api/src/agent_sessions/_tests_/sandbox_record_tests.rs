//! The sandbox record of a branch's message: the resume of a paused sandbox, a new sandbox
//! after a loss, the reader reports, and the routes of a deployment without branch sandboxes.

use mkc_store_interface::agent_sandboxes::{BranchSandboxSetup, BranchSandboxState};
use serde_json::json;
use uuid::Uuid;

use super::fixture_records::{id, now};
use super::support::{
    Fixture, PROJECT, Reader, action, branch, branches, get, one, post, sessions,
};

#[tokio::test]
async fn a_message_to_a_paused_branch_resumes_it_once_a_place_is_free() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let paused = fixture
        .create_branch(PROJECT, Reader::Owner, "main", "First task")
        .await;
    let resumer = fixture
        .add_session(Reader::Owner, &paused["session"], "Second task")
        .await;
    let branch_id = id(&paused["branch"]["id"]);
    fixture.finish_sandbox_starts();
    fixture.pause_sandbox(branch_id);
    let busy = fixture
        .create_branch(PROJECT, Reader::Admin, "main", "Busy task")
        .await;
    let idle = fixture
        .create_branch(PROJECT, Reader::Member, "main", "Idle task")
        .await;
    let path = format!("{}/messages", one(PROJECT, &resumer));
    let send = || post(Reader::Owner, &path, json!({"body": "Continue"}));
    let error = fixture.response(send(), 400).await;
    assert_eq!(error["error"]["reason"], "agent-sandbox-limit");
    let read = fixture
        .response(get(Some(Reader::Owner), &one(PROJECT, &resumer)), 200)
        .await;
    assert_eq!(read["lastSequence"], 1, "the refused message is not stored");

    fixture.finish_sandbox_starts();
    fixture.run_turn(&busy["session"]);
    fixture.discard_waiting_message(&idle["session"]);
    fixture.response(send(), 201).await;
    let record = fixture.sandbox(branch_id).unwrap();
    assert_eq!(
        (record.state, record.trigger_session_id),
        (BranchSandboxState::Starting, id(&resumer["id"]))
    );
    assert_eq!(
        fixture.sandbox_states(&[&busy, &idle]).await,
        ["running", "paused"]
    );
}

#[tokio::test]
async fn a_message_after_a_loss_starts_a_new_sandbox_that_restarts() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let created = fixture
        .create_branch(PROJECT, Reader::Owner, "main", "First task")
        .await;
    let branch_id = id(&created["branch"]["id"]);
    let session = id(&created["session"]["id"]);
    let first = fixture.sandbox(branch_id).unwrap();
    assert_eq!(
        (first.state, first.restart, first.trigger_session_id),
        (BranchSandboxState::Starting, false, session),
        "the start's own record"
    );
    fixture.lose_sandbox(branch_id);
    assert_eq!(fixture.sandbox_states(&[&created]).await, ["lost"]);

    let path = format!("{}/messages", one(PROJECT, &created["session"]));
    fixture
        .response(post(Reader::Owner, &path, json!({"body": "Continue"})), 201)
        .await;
    let record = fixture.sandbox(branch_id).unwrap();
    assert_ne!(record.id, first.id);
    assert_eq!(
        (
            record.state,
            record.setup,
            record.restart,
            record.trigger_session_id
        ),
        (
            BranchSandboxState::Starting,
            BranchSandboxSetup::Cloning,
            true,
            session
        )
    );
    assert_eq!(fixture.sandbox_records(), 2);

    fixture.lose_sandbox(branch_id);
    let added = fixture
        .add_session(Reader::Owner, &created["session"], "Second task")
        .await;
    let record = fixture
        .sandbox(branch_id)
        .map(|record| (record.state, record.restart, record.trigger_session_id));
    assert_eq!(
        record,
        Some((BranchSandboxState::Starting, true, id(&added["id"]))),
        "the first message of a new session also starts a new sandbox"
    );
    assert_eq!(fixture.sandbox_records(), 3);
}

#[tokio::test]
async fn reader_reports_record_the_time_only_while_the_sandbox_runs() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First task")
        .await;
    let branch_id = id(&created["branch"]["id"]);
    fixture.finish_sandbox_starts();
    let report = format!("{}/reader", branch(PROJECT, &created["branch"]["id"]));
    fixture
        .response(action(Reader::Reviewer, &report), 204)
        .await;
    assert_eq!(fixture.sandbox(branch_id).unwrap().reader_at, Some(now()));

    fixture.pause_sandbox(branch_id);
    fixture
        .response(action(Reader::Reviewer, &report), 204)
        .await;
    let record = fixture.sandbox(branch_id).unwrap();
    assert_eq!(
        (record.state, record.reader_at),
        (BranchSandboxState::Paused, None)
    );
    let unknown = format!("{}/{}/reader", branches(PROJECT), Uuid::now_v7());
    let error = fixture
        .response(action(Reader::Reviewer, &unknown), 404)
        .await;
    assert_eq!(error["error"]["reason"], "not-found");
}

#[tokio::test]
async fn without_branch_sandbox_settings_starts_and_messages_are_unavailable() {
    let Some(fixture) = Fixture::without_branch_sandboxes() else {
        return;
    };
    let configuration = fixture.response(get(None, "/v1/configuration"), 200).await;
    assert_eq!(configuration["branchSandboxes"], false);
    let unknown = Uuid::now_v7();
    for (path, body) in [
        (
            branches(PROJECT),
            json!({"startBranch": "main", "message": "Start"}),
        ),
        (
            format!("{}/{unknown}/sessions", branches(PROJECT)),
            json!({"message": "Start"}),
        ),
        (
            format!("{}/{unknown}/messages", sessions(PROJECT)),
            json!({"body": "Continue"}),
        ),
    ] {
        let error = fixture
            .response(post(Reader::Owner, &path, body), 503)
            .await;
        assert_eq!(error["error"]["reason"], "operation-unavailable", "{path}");
    }
    let report = format!("{}/{unknown}/reader", branches(PROJECT));
    let error = fixture.response(action(Reader::Owner, &report), 404).await;
    assert_eq!(
        error["error"]["reason"], "not-found",
        "the report is not gated"
    );
}
