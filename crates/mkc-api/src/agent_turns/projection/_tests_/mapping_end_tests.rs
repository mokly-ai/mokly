//! Main and child turn ends carried by literal receipts.

#![allow(clippy::unwrap_used)]

use std::collections::HashSet;

use mkc_store_interface::agent_receipt_projection::RunnerChildThread;
use mkc_store_interface::agent_session_events::{
    SubagentEvent, TurnEndEvent, TurnEndReason, TurnEndState, TurnError, TurnFile, TurnFileChange,
};
use runner_receiver::StoredReceipt;
use serde_json::{Value, json};
use uuid::Uuid;

use super::super::{Effect, EndEvent, Projection};
use super::map;
use super::tests::{MESSAGE, OWNER, SESSION, TURN, at, receipt};

#[test]
fn child_announcements_route_child_ends_and_drop_foreign_threads() {
    let other_session = Uuid::from_u128(99);
    let projected = map(
        vec![
            receipt(
                1,
                json!({
                    "type": "thread.started", "threadId": "child", "parentThreadId": SESSION,
                    "parentTurnId": TURN, "agent": "claude", "description": "Check the header"
                }),
                Value::Null,
            ),
            receipt(
                2,
                json!({
                    "type": "turn.failed", "threadId": "child", "turnId": "child-turn",
                    "error": {"code": "agent_failed", "message": "Agent exited"},
                    "durationMs": 7, "userMessageIds": []
                }),
                json!({"threadId": "child", "turnId": "child-turn"}),
            ),
            receipt(
                3,
                json!({
                    "type": "assistant.delta", "threadId": other_session, "turnId": TURN,
                    "messageId": "reply", "text": "foreign"
                }),
                Value::Null,
            ),
        ],
        &HashSet::from([SESSION]),
        &[],
        at(),
    );
    assert_eq!(
        projected,
        Projection {
            unknown_threads: true,
            effects: vec![
                Effect::Child {
                    owner: OWNER,
                    at: at(),
                    child: RunnerChildThread {
                        stream_id: "first".into(),
                        thread_id: "child".into(),
                        parent_thread: SESSION.to_string(),
                        session_id: SESSION,
                        session_turn_id: TURN,
                    },
                    event: SubagentEvent {
                        turn_id: TURN.to_string(),
                        thread: "child".into(),
                        parent_thread: None,
                        description: Some("Check the header".into()),
                    },
                },
                Effect::End(EndEvent {
                    owner: OWNER,
                    receipt_id: 1_002,
                    at: at(),
                    stream: "first".into(),
                    consumed: Vec::new(),
                    event: TurnEndEvent {
                        turn_id: "child-turn".into(),
                        thread: Some("child".into()),
                        state: TurnEndState::Failed,
                        cause: None,
                        duration_ms: 7,
                        files: Vec::new(),
                        omitted_file_count: 0,
                        files_unavailable: true,
                        error: Some(TurnError {
                            code: "agent_failed".into(),
                            message: "Agent exited".into()
                        }),
                        end_reason: None,
                    },
                }),
            ],
        }
    );
}

#[test]
fn the_first_end_keeps_changed_files_and_consumed_messages() {
    let outcome = json!({
        "type": "turn.completed", "threadId": SESSION, "turnId": TURN,
        "state": "finished", "durationMs": 45, "files": [{
            "rootId": "checkout", "path": "real-current.rs", "previousPath": "real-previous.rs",
            "displayPath": "[redacted]-new.rs", "previousDisplayPath": "[redacted]-old.rs",
            "change": "renamed", "added": 3, "removed": 1
        }, {
            "rootId": "checkout", "path": "plain.rs", "change": "added", "added": 1, "removed": 0
        }], "omittedFileCount": 2, "userMessageIds": [MESSAGE], "endReason": "background_work_limit"
    });
    let projected = map(
        vec![
            receipt(
                1,
                outcome.clone(),
                json!({"threadId": SESSION, "turnId": TURN}),
            ),
            receipt(2, outcome, Value::Null),
        ],
        &HashSet::from([SESSION]),
        &[],
        at(),
    );
    let [Effect::End(end)] = projected.effects.as_slice() else {
        unreachable!("expected one projected turn end");
    };
    let json = serde_json::to_string(&end.event).unwrap();
    assert!(
        !json.contains("real-current.rs") && !json.contains("real-previous.rs"),
        "projected turn-end contains a real path with a display copy: {json}"
    );
    assert_eq!(
        projected.effects,
        [Effect::End(EndEvent {
            owner: OWNER,
            receipt_id: 1_001,
            at: at(),
            stream: "first".into(),
            consumed: vec![MESSAGE],
            event: TurnEndEvent {
                turn_id: TURN.to_string(),
                thread: None,
                state: TurnEndState::Finished,
                cause: None,
                duration_ms: 45,
                files: vec![
                    TurnFile {
                        path: "[redacted]-new.rs".into(),
                        previous_path: Some("[redacted]-old.rs".into()),
                        change: TurnFileChange::Renamed,
                        added: 3,
                        removed: 1,
                    },
                    TurnFile {
                        path: "plain.rs".into(),
                        previous_path: None,
                        change: TurnFileChange::Added,
                        added: 1,
                        removed: 0,
                    },
                ],
                omitted_file_count: 2,
                files_unavailable: false,
                error: None,
                end_reason: Some(TurnEndReason::BackgroundWorkLimit),
            },
        })]
    );
}

#[test]
fn a_refused_end_is_a_failed_end_without_runner_details() {
    let refused: StoredReceipt = serde_json::from_value(json!({
        "stream_id": "first",
        "event_number": 2,
        "delivery": {
            "ended_turn": {"threadId": SESSION, "turnId": TURN},
            "event": {"Refused": {
                "streamId": "first", "eventNumber": 2, "eventType": "turn.completed", "reason": "invalid"
            }}
        }
    })).unwrap();
    let projected = map(vec![(1_202, refused)], &HashSet::from([SESSION]), &[], at());
    assert_eq!(
        projected.effects,
        [Effect::End(EndEvent {
            owner: OWNER,
            receipt_id: 1_202,
            at: at(),
            stream: "first".into(),
            consumed: Vec::new(),
            event: TurnEndEvent {
                turn_id: TURN.to_string(),
                thread: None,
                state: TurnEndState::Failed,
                cause: None,
                duration_ms: 0,
                files: Vec::new(),
                omitted_file_count: 0,
                files_unavailable: true,
                error: Some(TurnError {
                    code: "end-refused".into(),
                    message: "The runner's end event was refused.".into()
                }),
                end_reason: None,
            },
        })]
    );
}
