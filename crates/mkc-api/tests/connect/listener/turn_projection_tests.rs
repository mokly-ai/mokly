//! Complete and interrupted turns through the running API and its Postgres projector.

use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_store_interface::agent_session_events::{
    TurnEndCause, TurnEndState, TurnFile, TurnFileChange,
};
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::agent_turns::TurnStopCause;
use mokly_link::socket::CloseCode;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::files::reports::{ChangeKind, ChangedFile, TurnChangedFile};
use runner_protocol::ids::{MessageId, RootId};
use runner_protocol::turn_events::{AssistantCompleted, TurnContext};
use runner_protocol::wire::Count;
use serde_json::json;
use uuid::Uuid;

use crate::application_fixture::HttpApi;
use crate::fixture::{Harness, SANDBOX, now};

use super::turn_projection_fixture::{
    FIRST, changes_report, connect, notices, open_turn, runner, session_events, waiting,
};

#[tokio::test]
async fn runner_receipts_project_session_events_and_end_the_turn_once() {
    let db = Harness::new().unwrap();
    let (_relay, mut inbound) = notices(&db).await;
    let session = waiting(&db);
    let api = HttpApi::start_with_turns(&db, 100, true).await;
    let grant = api.seed_grant(&db, SANDBOX, 73);
    let mut runner = runner(&db);
    let mut peer = connect(&api, &grant).await;
    let (mut channel, turn) = open_turn(&mut runner, &mut peer).await;
    let turn_id = Uuid::parse_str(turn.turn_id.as_str()).unwrap();
    assert!(db.transaction(|q| q.set_agent_turn_stop_cause(turn_id, TurnStopCause::Member)));
    let context = TurnContext {
        thread_id: turn.thread_id.clone(),
        turn_id: turn.turn_id.clone(),
    };
    runner
        .emit(
            &channel,
            BuiltinEvent::AssistantCompleted(AssistantCompleted {
                turn: context,
                message_id: MessageId::new("assistant-reply").unwrap(),
                text: "first second ".into(),
                user_message_ids: vec![turn.message.id.clone()],
            }),
        )
        .await;
    runner
        .emit(
            &channel,
            serde_json::from_value(json!({
                "type": "tool.updated", "threadId": turn.thread_id, "turnId": turn.turn_id,
                "tool": {
                    "id": "read-1", "name": "Read", "kind": "read", "target": "src/index.ts",
                    "state": "done", "detail": "transient tool detail", "omittedDetailBytes": 0
                }
            }))
            .unwrap(),
        )
        .await;
    let mut end = runner.finish_running(&turn.turn_id);
    end.duration_ms = Count::new(560).unwrap();
    end.files = vec![TurnChangedFile {
        root_id: RootId::new("repo").unwrap(),
        file: ChangedFile {
            path: "src/real-current.ts".into(),
            previous_path: Some("src/real-previous.ts".into()),
            change: ChangeKind::Renamed,
            display_path: Some("src/[redacted]-current.ts".into()),
            previous_display_path: Some("src/[redacted]-previous.ts".into()),
            added: Count::new(1).unwrap(),
            removed: Count::ZERO,
        },
    }];
    runner
        .emit(&channel, BuiltinEvent::TurnCompleted(end))
        .await;
    runner.delta(&channel, &turn.turn_id, "late text").await;
    runner.emit(&channel, changes_report()).await;
    runner
        .wait_for_confirmation(&mut channel, 9, "all turn receipts")
        .await;
    let events = session_events(&db, &mut inbound, session, |events, commits| {
        commits == 7
            && events
                .iter()
                .any(|event| matches!(event.kind, SessionEventKind::TurnEnd(_)))
    })
    .await;
    let kinds = events.iter().map(|event| &event.kind).collect::<Vec<_>>();
    let [
        SessionEventKind::Message { message_id, .. },
        SessionEventKind::Turn(start),
        middle @ ..,
        SessionEventKind::Reply(reply),
        SessionEventKind::Tool(tool),
        SessionEventKind::TurnEnd(end),
    ] = kinds.as_slice()
    else {
        unreachable!("unexpected session event sequence: {kinds:?}");
    };
    assert_eq!(*message_id, FIRST);
    assert_eq!(start.turn_id.to_string(), turn.turn_id.as_str());
    assert_eq!(
        middle
            .iter()
            .map(|kind| {
                let SessionEventKind::Text(text) = kind else {
                    unreachable!("expected streamed text")
                };
                text.text.as_str()
            })
            .collect::<String>(),
        "first second "
    );
    assert_eq!(reply.text, "first second ");
    assert_eq!(reply.answers, [FIRST.to_string()]);
    assert_eq!(tool.tool.target, "src/index.ts");
    assert_eq!(end.turn_id, start.turn_id.to_string());
    assert_eq!(end.state, TurnEndState::Finished);
    assert_eq!(end.cause, Some(TurnEndCause::Member));
    assert_eq!(end.duration_ms, 560);
    assert_eq!(
        end.files,
        [TurnFile {
            path: "src/[redacted]-current.ts".into(),
            previous_path: Some("src/[redacted]-previous.ts".into()),
            change: TurnFileChange::Renamed,
            added: 1,
            removed: 0,
        }]
    );
    assert_eq!(
        db.transaction(|q| q.running_agent_turn(session.id, now())),
        None
    );
    api.stop().await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "projection test shutdown")
        .await;
}

#[tokio::test]
async fn replica_shutdown_during_a_turn_keeps_pending_receipts_and_one_end() {
    let db = Harness::new().unwrap();
    let (_relay, mut inbound) = notices(&db).await;
    let session = waiting(&db);
    let first = HttpApi::start_with_turns(&db, 100, true).await;
    let grant = first.seed_grant(&db, SANDBOX, 73);
    let mut runner = runner(&db);
    let mut peer = connect(&first, &grant).await;
    let (mut channel, turn) = open_turn(&mut runner, &mut peer).await;
    session_events(&db, &mut inbound, session, |events, _| {
        streamed_text(events) == "first second "
    })
    .await;

    let mut record = db.connection();
    record.batch_execute("BEGIN").unwrap();
    agent_branch_sandboxes::table
        .find(SANDBOX)
        .select(agent_branch_sandboxes::id)
        .for_update()
        .first::<Uuid>(&mut record)
        .unwrap();
    runner
        .delta(&channel, &turn.turn_id, "before restart ")
        .await;
    runner
        .wait_for_confirmation(&mut channel, 5, "the receipt with projection held")
        .await;
    assert_eq!(
        db.transaction(|q| q.runners_with_pending_receipts()).len(),
        1
    );
    first.stop().await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "first API shut down")
        .await;
    record.batch_execute("COMMIT").unwrap();

    let second = HttpApi::start_with_turns(&db, 200, true).await;
    let mut peer = connect(&second, &grant).await;
    let mut channel = runner.open(&mut peer).await;
    runner.delta(&channel, &turn.turn_id, "after restart").await;
    let end = runner.finish_running(&turn.turn_id);
    runner
        .emit(&channel, BuiltinEvent::TurnCompleted(end))
        .await;
    runner
        .wait_for_confirmation(&mut channel, 8, "the receipt after restart")
        .await;
    let events = session_events(&db, &mut inbound, session, |events, _| {
        events
            .iter()
            .any(|event| matches!(event.kind, SessionEventKind::TurnEnd(_)))
    })
    .await;
    assert_eq!(
        streamed_text(&events),
        "first second before restart after restart"
    );
    assert_eq!(
        events
            .iter()
            .filter(|event| matches!(event.kind, SessionEventKind::TurnEnd(_)))
            .count(),
        1
    );
    assert_eq!(
        db.transaction(|q| q.running_agent_turn(session.id, now())),
        None
    );
    assert!(
        db.transaction(|q| q.runners_with_pending_receipts())
            .is_empty()
    );
    second.stop().await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "second API shut down")
        .await;
}

fn streamed_text(events: &[mkc_store_interface::agent_sessions::SessionEvent]) -> String {
    events
        .iter()
        .filter_map(|event| match &event.kind {
            SessionEventKind::Text(text) => Some(text.text.as_str()),
            _ => None,
        })
        .collect()
}
