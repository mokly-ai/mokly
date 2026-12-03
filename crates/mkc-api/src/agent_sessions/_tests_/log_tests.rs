//! Messages, stops, and ends share a gapless session log.

use serde_json::json;

use super::support::{Fixture, NOW, PROJECT, READY, Reader, action, get, one, post};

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
    fixture.response(action(starter, &stop), 204).await;
    let ended = fixture.response(action(owner, &end), 200).await;
    assert_eq!(ended["endedAt"], NOW);
    assert_eq!(ended["endedBy"], owner.view());
    assert_eq!(ended["endCause"], "member");
    assert_eq!(ended["lastSequence"], 5);
    assert_eq!(fixture.response(action(starter, &end), 200).await, ended);
    fixture.response(action(starter, &stop), 204).await;

    let read = Some(Reader::Reviewer);
    let page = fixture
        .response(get(read, &format!("{events}?limit=2")), 200)
        .await;
    assert_eq!(
        page,
        json!({ "items": [first, {"kind":"stop", "sequence":2, "actor":starter.view(), "createdAt":NOW}], "nextAfter": 2, "hasMore": true })
    );
    let page = fixture
        .response(get(read, &format!("{events}?after=2&limit=2")), 200)
        .await;
    assert_eq!(
        page,
        json!({ "items": [second, {"kind":"stop", "sequence":4, "actor":starter.view(), "createdAt":NOW}], "nextAfter": 4, "hasMore": true })
    );
    let page = fixture
        .response(get(read, &format!("{events}?after=4")), 200)
        .await;
    assert_eq!(
        page,
        json!({ "items": [{"kind":"end", "sequence":5, "actor":owner.view(), "createdAt":NOW, "cause":"member"}], "nextAfter": 5, "hasMore": false })
    );
    let page = fixture
        .response(get(read, &format!("{events}?after=5")), 200)
        .await;
    assert_eq!(
        page,
        json!({ "items": [], "nextAfter": 5, "hasMore": false })
    );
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
