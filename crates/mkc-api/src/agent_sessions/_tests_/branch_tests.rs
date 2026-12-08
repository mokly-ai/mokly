//! Agent branches and their first messages commit as one unit.

use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::{
    agent_branches, agent_session_events, agent_session_messages, agent_sessions,
};
use regex::Regex;
use serde_json::json;
use uuid::Uuid;

use super::support::{Fixture, NOW, OTHER, PROJECT, Reader, branch, branches, get, one, post};

#[tokio::test]
async fn first_message_creates_an_agent_branch_and_session() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let message = " Change the title\0 ";
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", message)
        .await;
    let record = &created["branch"];
    let session = &created["session"];
    assert_eq!(
        record,
        &json!({
            "id": record["id"], "projectId": PROJECT, "name": record["name"],
            "startBranch": "main", "creator": Reader::Member.view(), "createdAt": NOW,
            "onGitHub": false, "pullRequest": null,
        })
    );
    assert!(
        Regex::new(r"^editor-3/[a-z]+-[a-z0-9]{4}$")
            .unwrap()
            .is_match(record["name"].as_str().unwrap())
    );
    assert_eq!(session["agentBranchId"], record["id"]);
    assert_eq!(session["branch"], record["name"]);
    assert_eq!(session["agent"], "claude");
    assert_eq!(session["title"], json!(null));
    assert_eq!(session["lastSequence"], 1);
    let path = branch(PROJECT, &record["id"]);
    for reader in [Reader::Reviewer, Reader::DirectReviewer] {
        assert_eq!(
            fixture.response(get(Some(reader), &path), 200).await,
            *record
        );
    }
    for (reader, path) in [
        (None, path),
        (Some(Reader::Owner), branch(OTHER, &record["id"])),
        (Some(Reader::Owner), branch(PROJECT, &json!(Uuid::nil()))),
    ] {
        let error = fixture.response(get(reader, &path), 404).await;
        assert_eq!(error["error"]["reason"], "not-found");
    }
    let path = format!("{}/events", one(PROJECT, session));
    let events = fixture
        .response(get(Some(Reader::Reviewer), &path), 200)
        .await;
    assert_eq!(
        events,
        json!({"items": [{"kind": "message", "sequence": 1, "createdAt": NOW,
        "actor": Reader::Member.view(), "messageId": events["items"][0]["messageId"], "body": message}], "nextCursor": null})
    );
    let mut db = fixture.connection();
    diesel::update(
        agent_sessions::table.find(session["id"].as_str().unwrap().parse::<Uuid>().unwrap()),
    )
    .set(agent_sessions::title.eq("Adjust the header"))
    .execute(&mut db)
    .unwrap();
    let read = fixture
        .response(get(Some(Reader::Reviewer), &one(PROJECT, session)), 200)
        .await;
    assert_eq!(read["title"], "Adjust the header");
}

#[tokio::test]
async fn branch_names_retry_project_conflicts() {
    let Some(fixture) = Fixture::with_colliding_names(true) else {
        return;
    };
    let first = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First task")
        .await;
    let second = fixture
        .create_branch(PROJECT, Reader::Member, "main", "Second task")
        .await;
    assert_eq!(first["branch"]["name"], "editor-3/amsterdam-aaaa");
    assert_eq!(second["branch"]["name"], "editor-3/cairo-aaaa");
    let mut db = fixture.connection();
    assert_eq!(
        agent_branches::table
            .count()
            .get_result::<i64>(&mut db)
            .unwrap(),
        2
    );
    assert_eq!(
        agent_sessions::table
            .count()
            .get_result::<i64>(&mut db)
            .unwrap(),
        2
    );
}

#[tokio::test]
async fn first_message_failure_rolls_back_the_new_branch_or_session() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let session = fixture.start(Reader::Owner).await;
    let mut db = fixture.connection();
    db.batch_execute(
        "CREATE FUNCTION reject_first_message() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'test first message insert failure'; END; $$;
        CREATE TRIGGER reject_first_message BEFORE INSERT ON agent_session_events FOR EACH ROW
        EXECUTE FUNCTION reject_first_message();",
    )
    .unwrap();
    for (path, command) in [
        (
            branches(PROJECT),
            json!({"startBranch": "main", "message": "First task"}),
        ),
        (
            format!("{}/sessions", branch(PROJECT, &session["agentBranchId"])),
            json!({"message": "Another task"}),
        ),
    ] {
        let error = fixture
            .response(post(Reader::Owner, &path, command), 500)
            .await;
        assert_eq!(error["error"]["reason"], "internal-error");
        let counts = [
            agent_branches::table
                .count()
                .get_result::<i64>(&mut db)
                .unwrap(),
            agent_sessions::table
                .count()
                .get_result::<i64>(&mut db)
                .unwrap(),
            agent_session_messages::table
                .count()
                .get_result::<i64>(&mut db)
                .unwrap(),
            agent_session_events::table
                .count()
                .get_result::<i64>(&mut db)
                .unwrap(),
        ];
        assert_eq!(counts, [1, 1, 1, 1]);
    }
}
