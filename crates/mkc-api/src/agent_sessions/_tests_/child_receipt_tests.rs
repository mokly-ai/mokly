//! Child identifiers survive storage and routing across projection batches.

use chrono::TimeDelta;
use mkc_store_interface::agent_session_events::{ReplyEvent, SubagentEvent};
use mkc_store_interface::agent_sessions::SessionEventKind;
use serde_json::json;
use sha2::{Digest, Sha256};

use crate::agent_turns::runtime::project_receipts;

use super::fixture_records::now;
use super::support::{Fixture, Reader};
use super::turn_receipt_support::{RUNNER, ReceiptFeed, events};
use super::turn_stop_support::{seed_turn, write};

#[tokio::test]
async fn a_child_thread_with_nul_maps_and_receipts_keep_projecting() {
    assert_child_projects("before\0after").await;
}

#[tokio::test]
async fn a_child_thread_with_a_4_kib_id_maps_and_receipts_keep_projecting() {
    let child = (0_u8..128)
        .map(|block| Sha256::digest([block]))
        .flat_map(|digest| digest.into_iter().map(|byte| char::from(33 + byte % 90)))
        .collect::<String>();
    assert_eq!(child.len(), 4096);
    assert_child_projects(&child).await;
}

async fn assert_child_projects(child: &str) {
    let fixture = Fixture::new().expect("turn receipt tests require Postgres");
    let session = fixture.start(Reader::Owner).await;
    fixture.finish_sandbox_starts();
    let turn = seed_turn(&fixture, &session, 10, now() + TimeDelta::hours(1), None);
    let mut feed = ReceiptFeed::open(&fixture, turn.sandbox_id, turn.session_id, turn.id).await;
    feed.confirm(json!({
        "type": "thread.started", "threadId": child, "parentThreadId": turn.session_id,
        "parentTurnId": turn.id, "agent": "claude", "description": "Check the change"
    }))
    .await;
    let first = project_receipts(fixture.store.as_ref(), RUNNER.as_bytes(), now());
    assert!(first.is_ok(), "child announcement must project: {first:?}");
    write(&fixture, |queries| {
        let children = queries.runner_child_threads(RUNNER.as_bytes())?;
        assert_eq!(
            children
                .iter()
                .map(|row| row.thread_id.as_str())
                .collect::<Vec<_>>(),
            [child]
        );
        assert_eq!(children[0].parent_thread, turn.session_id.to_string());
        Ok(())
    });

    feed.confirm(json!({
        "type": "turn.started", "threadId": child, "turnId": "child-turn",
        "choice": {"agent": "claude", "model": "sonnet", "effort": "low", "fast": false},
        "messageIds": [], "startedAt": 0
    }))
    .await;
    feed.confirm(json!({
        "type": "assistant.completed", "threadId": child, "turnId": "child-turn",
        "messageId": "child-reply", "text": "Checked the change.", "userMessageIds": []
    }))
    .await;
    project_receipts(fixture.store.as_ref(), RUNNER.as_bytes(), now()).unwrap();
    let log = events(&fixture, turn.session_id);
    assert_eq!(log.len(), 2);
    assert_eq!(
        log.first(),
        Some(&SessionEventKind::Subagent(SubagentEvent {
            turn_id: turn.id.to_string(),
            thread: child.into(),
            parent_thread: None,
            description: Some("Check the change".into()),
        }))
    );
    assert_eq!(
        log.get(1),
        Some(&SessionEventKind::Reply(ReplyEvent {
            turn_id: "child-turn".into(),
            thread: Some(child.into()),
            message_id: "child-reply".into(),
            text: "Checked the change.".into(),
            answers: Vec::new(),
        }))
    );
}
