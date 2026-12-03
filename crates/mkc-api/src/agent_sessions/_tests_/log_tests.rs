//! Messages, stops, and ends share a gapless session log.

use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_session_messages;
use serde_json::json;
use uuid::Uuid;

use super::support::{
    Fixture, NOW, OTHER, OTHER_READY, PROJECT, READY, Reader, action, get, one, post, sessions,
};

#[tokio::test]
async fn starter_messages_and_stops_and_owner_end_advance_the_log_once() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let starter = Reader::Member;
    let owner = Reader::Owner;
    let session = fixture.start(starter, READY, "claude").await;
    let path = one(PROJECT, &session);
    let stop = format!("{path}/stop");
    let send = format!("{path}/messages");
    let end = format!("{path}/end");
    let events = format!("{path}/events");

    for refused in [
        post(owner, &send, json!({"body": "Change the title"})),
        action(owner, &stop),
        action(Reader::DirectMember, &end),
    ] {
        assert_eq!(
            fixture.response(refused, 403).await["error"]["reason"],
            "permission-denied"
        );
    }
    fixture.response(action(starter, &stop), 204).await;
    let first = fixture
        .response(
            post(starter, &send, json!({"body": " Change the title\0 "})),
            201,
        )
        .await;
    assert_eq!(
        first,
        json!({
            "kind": "message", "sequence": 1, "actor": starter.view(), "createdAt": NOW,
            "messageId": first["messageId"], "body": " Change the title\0 ",
        })
    );
    fixture.response(action(starter, &stop), 204).await;
    fixture.response(action(starter, &stop), 204).await;
    let second = fixture
        .response(
            post(starter, &send, json!({"body": "Use the short title"})),
            201,
        )
        .await;
    assert_eq!(second["sequence"], 3);
    let ended = fixture.response(action(owner, &end), 200).await;
    assert_eq!(ended["endedAt"], NOW);
    assert_eq!(ended["endedBy"], owner.view());
    assert_eq!(ended["endCause"], "member");
    assert_eq!(ended["lastSequence"], 4);
    assert_eq!(fixture.response(action(starter, &end), 200).await, ended);
    fixture.response(action(starter, &stop), 204).await;

    let read = Some(Reader::Reviewer);
    let page = fixture
        .response(get(read, &format!("{events}?limit=2")), 200)
        .await;
    assert_eq!(
        page,
        json!({ "items": [first, {"kind":"stop", "sequence":2, "actor":starter.view(), "createdAt":NOW}], "nextCursor": "2" })
    );
    let cursor = page["nextCursor"].as_str().unwrap();
    let page = fixture
        .response(get(read, &format!("{events}?after={cursor}&limit=1")), 200)
        .await;
    assert_eq!(page, json!({ "items": [second], "nextCursor": "3" }));
    let cursor = page["nextCursor"].as_str().unwrap();
    let page = fixture
        .response(get(read, &format!("{events}?after={cursor}&limit=1")), 200)
        .await;
    assert_eq!(
        page,
        json!({ "items": [{"kind":"end", "sequence":4, "actor":owner.view(), "createdAt":NOW, "cause":"member"}], "nextCursor": null })
    );
    let page = fixture
        .response(get(read, &format!("{events}?after=4")), 200)
        .await;
    assert_eq!(page, json!({ "items": [], "nextCursor": null }));
}

#[tokio::test]
async fn sending_with_a_session_id_from_another_project_leaves_both_logs_empty() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let starter = Reader::Member;
    let session = fixture.start(starter, READY, "claude").await;
    let other = fixture
        .response(
            post(
                starter,
                &sessions(OTHER),
                json!({"publicationId": OTHER_READY, "agent": "claude"}),
            ),
            201,
        )
        .await;
    let wrong_path = format!("{}/messages", one(PROJECT, &other));
    let (status, body) = fixture
        .exchange(post(
            starter,
            &wrong_path,
            json!({"body": "Change the title"}),
        ))
        .await;
    let mut logs = Vec::new();
    for (project, session) in [(PROJECT, &session), (OTHER, &other)] {
        let path = format!("{}/events", one(project, session));
        logs.push(fixture.response(get(Some(starter), &path), 200).await);
    }
    let empty = json!({"items": [], "nextCursor": null});
    assert_eq!(
        (status, body["error"]["reason"].as_str(), logs),
        (404, Some("not-found"), vec![empty.clone(), empty])
    );
}

#[tokio::test]
async fn message_event_insert_failure_rolls_back_message_and_sequence() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let starter = Reader::Member;
    let session = fixture.start(starter, READY, "claude").await;
    let path = one(PROJECT, &session);
    let session_id: Uuid = session["id"].as_str().unwrap().parse().unwrap();
    let send = format!("{path}/messages");
    let mut db = fixture.connection();
    db.batch_execute(
        "CREATE FUNCTION reject_message_event() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
             RAISE EXCEPTION 'test message event insert failure';
         END;
         $$;
         CREATE TRIGGER reject_message_event
             BEFORE INSERT ON agent_session_events FOR EACH ROW
             WHEN (NEW.kind = 'message') EXECUTE FUNCTION reject_message_event();",
    )
    .unwrap();

    let error = fixture
        .response(
            post(starter, &send, json!({"body": "Change the title"})),
            500,
        )
        .await;
    assert_eq!(error["error"]["reason"], "internal-error");
    let stored = fixture.response(get(Some(starter), &path), 200).await;
    let message_count = agent_session_messages::table
        .filter(agent_session_messages::session_id.eq(session_id))
        .count()
        .get_result::<i64>(&mut db)
        .unwrap();
    assert_eq!((&stored["lastSequence"], message_count), (&json!(0), 0));

    db.batch_execute("DROP TRIGGER reject_message_event ON agent_session_events")
        .unwrap();
    let event = fixture
        .response(
            post(starter, &send, json!({"body": "Change the title"})),
            201,
        )
        .await;
    assert_eq!(event["sequence"], 1);
}

#[tokio::test]
async fn messages_accept_the_character_limit_and_reject_blank_or_oversized_text() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let session = fixture.start(Reader::Member, READY, "claude").await;
    let path = one(PROJECT, &session);
    let send = format!("{path}/messages");
    for body in ["\n\u{2003}\t".to_owned(), "a".repeat(16_001)] {
        let error = fixture
            .response(post(Reader::Member, &send, json!({"body": body})), 400)
            .await;
        assert_eq!(error["error"]["reason"], "validation-failed");
    }
    let body = format!("{}é", "a".repeat(15_999));
    let event = fixture
        .response(post(Reader::Member, &send, json!({"body":body})), 201)
        .await;
    assert_eq!(event["body"], body);
    assert_eq!(event["sequence"], 1);
    let path = format!("{path}/events?after=9007199254740992");
    let error = fixture
        .response(get(Some(Reader::Member), &path), 400)
        .await;
    assert_eq!(error["error"]["reason"], "validation-failed");
}
