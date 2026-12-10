//! Stored turn events use the public session log shape.

use mkc_store_interface::agent_session_events::{
    ReplyEvent, SessionTool, SubagentEvent, TextEvent, ToolEvent, ToolKind, ToolState,
    TurnEndCause, TurnEndEvent, TurnEndReason, TurnEndState, TurnError, TurnFile, TurnFileChange,
};
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::store::Callback;
use serde_json::json;

use super::fixture_records::{id, now};
use super::support::{Fixture, NOW, PROJECT, Reader, get, one};

#[tokio::test]
async fn projected_events_keep_their_fields_and_required_nulls_in_the_log() {
    let fixture = Fixture::new().expect("turn event tests require Postgres");
    let actor = Reader::Owner;
    let session = fixture.start(actor).await;
    let session_id = id(&session["id"]);
    let events = [
        SessionEventKind::Text(TextEvent {
            turn_id: "t-main".into(),
            thread: None,
            message_id: "reply-1".into(),
            text: "I updated the".into(),
        }),
        SessionEventKind::Reply(ReplyEvent {
            turn_id: "t-main".into(),
            thread: None,
            message_id: "reply-1".into(),
            text: "I updated the heading.".into(),
            answers: vec!["message-1".into()],
        }),
        SessionEventKind::Tool(ToolEvent {
            turn_id: "t-main".into(),
            thread: None,
            tool: SessionTool {
                id: "tool-1".into(),
                name: "Edit".into(),
                kind: ToolKind::Edit,
                target: "heading.tsx".into(),
                state: ToolState::Done,
            },
        }),
        SessionEventKind::Subagent(SubagentEvent {
            turn_id: "t-main".into(),
            thread: "child-1".into(),
            parent_thread: None,
            description: Some("Check the layout".into()),
        }),
        SessionEventKind::TurnEnd(TurnEndEvent {
            turn_id: "t-main".into(),
            thread: None,
            state: TurnEndState::Failed,
            cause: Some(TurnEndCause::Minutes),
            duration_ms: 1234,
            files: vec![TurnFile {
                path: "heading.tsx".into(),
                previous_path: None,
                change: TurnFileChange::Modified,
                added: 2,
                removed: 1,
            }],
            omitted_file_count: 0,
            files_unavailable: false,
            error: Some(TurnError {
                code: "fixture-error".into(),
                message: "Fixture error.".into(),
            }),
            end_reason: Some(TurnEndReason::BackgroundWorkLimit),
        }),
    ];
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            for event in &events {
                queries.append_agent_session_event(session_id, now(), event)?;
            }
            Ok(())
        }))
        .unwrap();
    let page = fixture
        .response(
            get(
                Some(actor),
                &format!("{}/events?after=1", one(PROJECT, &session)),
            ),
            200,
        )
        .await;
    assert_eq!(
        page,
        json!({
            "items": [
                {"kind": "text", "sequence": 2, "createdAt": NOW, "turnId": "t-main", "thread": null,
                 "messageId": "reply-1", "text": "I updated the"},
                {"kind": "reply", "sequence": 3, "createdAt": NOW, "turnId": "t-main", "thread": null,
                 "messageId": "reply-1", "text": "I updated the heading.", "answers": ["message-1"]},
                {"kind": "tool", "sequence": 4, "createdAt": NOW, "turnId": "t-main", "thread": null,
                 "tool": {"id": "tool-1", "name": "Edit", "kind": "edit", "target": "heading.tsx", "state": "done"}},
                {"kind": "subagent", "sequence": 5, "createdAt": NOW, "turnId": "t-main",
                 "thread": "child-1", "parentThread": null, "description": "Check the layout"},
                {"kind": "turn-end", "sequence": 6, "createdAt": NOW, "turnId": "t-main", "thread": null,
                 "state": "failed", "cause": "minutes", "durationMs": 1234, "omittedFileCount": 0,
                 "filesUnavailable": false, "files": [{"path": "heading.tsx", "previousPath": null,
                 "change": "modified", "added": 2, "removed": 1}],
                 "error": {"code": "fixture-error", "message": "Fixture error."}, "endReason": "background-work-limit"}
            ],
            "nextCursor": null
        })
    );
}
