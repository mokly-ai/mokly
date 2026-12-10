//! Literal receiver receipts at the boundary of the pure projector.

#![allow(clippy::unwrap_used)]

use std::collections::HashSet;

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_session_events::{
    ReplyEvent, SessionTool, TextEvent, ToolEvent, ToolKind, ToolState,
};
use mkc_store_interface::agent_sessions::SessionEventKind;
use runner_receiver::StoredReceipt;
use serde_json::{Value, json};
use uuid::Uuid;

use super::super::{Effect, LogEvent, Owner, Projection};
use super::map;

pub(super) const SESSION: Uuid = Uuid::from_u128(11);
pub(super) const TURN: Uuid = Uuid::from_u128(12);
pub(super) const MESSAGE: Uuid = Uuid::from_u128(13);
pub(super) const OWNER: Owner = Owner {
    session: SESSION,
    turn: TURN,
};

pub(super) fn at() -> DateTime<Utc> {
    DateTime::from_timestamp_millis(50).unwrap()
}

pub(super) fn receipt(number: u64, event: Value, end: Value) -> (i64, StoredReceipt) {
    let stored = serde_json::from_value(json!({
        "stream_id": "first",
        "event_number": number,
        "delivery": {
            "ended_turn": end,
            "event": {"Builtin": {
                "type": "event",
                "streamId": "first",
                "eventNumber": number,
                "occurredAt": 50,
                "event": event
            }}
        }
    }))
    .unwrap();
    (1_000 + i64::try_from(number).unwrap(), stored)
}

fn log(kind: SessionEventKind) -> Effect {
    Effect::Log(LogEvent {
        owner: OWNER,
        at: at(),
        kind,
    })
}

#[test]
fn consecutive_reply_deltas_and_tool_updates_share_one_event_each() {
    let delta = |number, text| {
        receipt(
            number,
            json!({
                "type": "assistant.delta", "threadId": SESSION, "turnId": TURN,
                "messageId": "reply", "text": text
            }),
            Value::Null,
        )
    };
    let tool = |number, state| {
        receipt(
            number,
            json!({
                "type": "tool.updated", "threadId": SESSION, "turnId": TURN,
                "tool": {
                    "id": "tool", "name": "Read", "kind": "read", "target": "src/main.rs",
                    "state": state, "detail": "filtered tool output", "omittedDetailBytes": 0
                }
            }),
            Value::Null,
        )
    };
    let projected = map(
        vec![
            delta(1, "first "),
            delta(2, "second"),
            receipt(3, json!({"type": "runner.ready"}), Value::Null),
            delta(4, " third"),
            receipt(
                5,
                json!({
                    "type": "assistant.completed", "threadId": SESSION, "turnId": TURN,
                    "messageId": "reply", "text": "first second third", "userMessageIds": [MESSAGE]
                }),
                Value::Null,
            ),
            tool(6, "running"),
            tool(7, "done"),
        ],
        &HashSet::from([SESSION]),
        &[],
        at(),
    );
    let text_event = |text: &str| {
        log(SessionEventKind::Text(TextEvent {
            turn_id: TURN.to_string(),
            thread: None,
            message_id: "reply".into(),
            text: text.into(),
        }))
    };
    assert_eq!(
        projected,
        Projection {
            effects: vec![
                text_event("first second"),
                text_event(" third"),
                log(SessionEventKind::Reply(ReplyEvent {
                    turn_id: TURN.to_string(),
                    thread: None,
                    message_id: "reply".into(),
                    text: "first second third".into(),
                    answers: vec![MESSAGE.to_string()],
                })),
                log(SessionEventKind::Tool(ToolEvent {
                    turn_id: TURN.to_string(),
                    thread: None,
                    tool: SessionTool {
                        id: "tool".into(),
                        name: "Read".into(),
                        kind: ToolKind::Read,
                        target: "src/main.rs".into(),
                        state: ToolState::Done,
                    },
                })),
            ],
            unknown_threads: false,
        }
    );
}

#[test]
fn changes_and_warning_receipts_project_count_and_the_refused_message() {
    let command = format!("message-{MESSAGE}-{TURN}");
    let warning = |number, command: &str| {
        receipt(
            number,
            json!({
                "type": "runner.warning", "code": "turn_not_running", "message": "Late", "commandId": command
            }),
            Value::Null,
        )
    };
    let projected = map(
        vec![
            receipt(
                1,
                json!({
                    "type": "files.snapshot", "rootId": "checkout", "report": "changes", "revision": 2,
                    "partNumber": 1, "partCount": 2, "baseBranch": "main", "files": [],
                    "summary": {"files": 0, "added": 0, "removed": 0},
                    "omitted": {"files": 0, "added": 0, "removed": 0},
                    "unpushedCommits": 4, "uncommittedFileCount": 0
                }),
                Value::Null,
            ),
            warning(2, "stop-not-a-message"),
            warning(3, &command),
        ],
        &HashSet::from([SESSION]),
        &[],
        at(),
    );
    assert_eq!(
        projected.effects,
        [
            Effect::Commits(4),
            Effect::WaitAgain {
                command,
                message: MESSAGE,
                turn: TURN
            },
        ]
    );
}
