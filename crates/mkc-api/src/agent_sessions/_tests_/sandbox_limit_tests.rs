//! The limit of two unpaused branch sandboxes in a workspace: the pause of the idlest sandbox,
//! and the `agent-sandbox-limit` refusal with the busy branches that the caller can read.

use axum::body::Body;
use axum::http::Method;
use chrono::Duration;
use serde_json::json;

use super::fixture_records::{id, now};
use super::seed::stored;
use super::support::{Fixture, OTHER, PROJECT, Reader, branch, branches, get, one, post, request};

#[tokio::test]
async fn a_start_at_the_limit_pauses_the_idlest_sandbox_then_the_oldest() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let first = fixture
        .create_branch(PROJECT, Reader::Owner, "main", "First task")
        .await;
    let second = fixture
        .create_branch(PROJECT, Reader::Admin, "main", "Second task")
        .await;
    fixture.finish_sandbox_starts();
    fixture.discard_waiting_message(&first["session"]);
    fixture.discard_waiting_message(&second["session"]);
    let third = fixture
        .create_branch(PROJECT, Reader::Member, "main", "Third task")
        .await;
    assert_eq!(
        fixture.sandbox_states(&[&first, &second, &third]).await,
        ["paused", "running", "starting"],
        "equal idle times pause the oldest record"
    );

    fixture.finish_sandbox_starts();
    fixture.discard_waiting_message(&third["session"]);
    let later = now() + Duration::minutes(1);
    fixture.read_branch_at(id(&second["branch"]["id"]), later);
    let fourth = fixture
        .create_branch(PROJECT, Reader::Owner, "main", "Fourth task")
        .await;
    assert_eq!(
        fixture
            .sandbox_states(&[&first, &second, &third, &fourth])
            .await,
        ["paused", "running", "paused", "starting"],
        "the idlest sandbox pauses, also when it is newer"
    );
}

#[tokio::test]
async fn a_start_between_two_running_turns_lists_the_readable_branches_and_writes_nothing() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let readable = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First task")
        .await;
    let turn = fixture
        .add_session(Reader::Owner, &readable["session"], "Second task")
        .await;
    let unreadable = fixture
        .create_branch(OTHER, Reader::Owner, "main", "Other task")
        .await;
    fixture.finish_sandbox_starts();
    fixture.run_turn(&turn);
    fixture.run_turn(&unreadable["session"]);
    let caller = Reader::DirectMember;
    let hide = format!("{}/hidden", one(PROJECT, &turn));
    let hide = request(Method::PUT, Some(caller), &hide, true)
        .body(Body::empty())
        .unwrap();
    fixture.response(hide, 204).await;
    let before = (stored(&fixture), fixture.sandbox_records());

    let start = json!({"startBranch": "main", "message": "Third task"});
    let error = fixture
        .response(post(caller, &branches(PROJECT), start), 400)
        .await;
    assert_eq!(error["error"]["reason"], "agent-sandbox-limit");
    assert_eq!(error["error"]["code"], "failed-precondition");
    assert_eq!(
        error["error"]["message"],
        "Two branches are running turns in this workspace."
    );
    let branch_read = fixture
        .response(
            get(Some(caller), &branch(PROJECT, &readable["branch"]["id"])),
            200,
        )
        .await;
    let session_read = fixture
        .response(get(Some(caller), &one(PROJECT, &turn)), 200)
        .await;
    assert_eq!(branch_read["sandbox"]["state"], "running");
    assert_eq!(session_read["hidden"], true);
    assert_eq!(
        error["error"]["data"],
        json!({"branches": [{"branch": branch_read, "session": session_read}]}),
        "one row, for the branch of the project that the caller can read, with its turn's session"
    );
    assert_eq!((stored(&fixture), fixture.sandbox_records()), before);
}

#[tokio::test]
async fn starting_sandboxes_are_busy_and_spent_minutes_refuse_first() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let first = fixture
        .create_branch(PROJECT, Reader::Owner, "main", "First task")
        .await;
    let second = fixture
        .create_branch(PROJECT, Reader::Admin, "main", "Second task")
        .await;
    let start = || {
        post(
            Reader::Member,
            &branches(PROJECT),
            json!({"startBranch": "main", "message": "Third task"}),
        )
    };
    let error = fixture.response(start(), 400).await;
    assert_eq!(error["error"]["reason"], "agent-sandbox-limit");
    let rows: Vec<_> = error["error"]["data"]["branches"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| {
            json!([
                row["branch"]["id"],
                row["branch"]["sandbox"],
                row["session"]["id"]
            ])
        })
        .collect();
    let starting = json!({"state": "starting", "step": "cloning", "link": null});
    assert_eq!(
        rows,
        [
            json!([first["branch"]["id"], starting, first["session"]["id"]]),
            json!([second["branch"]["id"], starting, second["session"]["id"]]),
        ],
        "each starting branch, with the session whose message started it"
    );

    fixture.spend_free_minutes();
    let error = fixture.response(start(), 400).await;
    assert_eq!(error["error"]["reason"], "agent-minutes-spent");
}
