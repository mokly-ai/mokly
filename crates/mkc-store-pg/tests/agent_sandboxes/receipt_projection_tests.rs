//! Receipt cursor, child thread and waiting-turn queries against PostgreSQL.

use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Text};
use mkc_store_interface::agent_receipt_projection::{
    ProjectionTurn, ReceiptCursor, RunnerChildThread,
};
use mkc_store_interface::agent_runner_commands::NewRunnerCommand;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use mkc_store_interface::agent_session_events::TextEvent;
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::activity_tests::{message, running, turn};
use super::support::{Database, PROJECT, SECOND_SESSION, branch, database, new_sandbox, time};

const RUNNER: &[u8] = b"test-runner";
const SANDBOX: Uuid = Uuid::from_u128(1001);
const TURN: Uuid = Uuid::from_u128(2001);

fn seed_runner(db: &Database) {
    db.write(|queries| running(queries, 1, branch(1), 0));
    diesel::sql_query(
        "INSERT INTO agent_runner_states (runner_id, sandbox_id, state) VALUES ($1, $2, '{}'::json)",
    )
    .bind::<Bytea, _>(RUNNER)
    .bind::<sql_types::Uuid, _>(SANDBOX)
    .execute(&mut db.connection()).unwrap();
}

fn store_receipt(db: &Database, stream: &[u8], number: i64, json: &str) {
    diesel::sql_query(
        "INSERT INTO agent_runner_receipts (runner_id, stream_id, event_number, receipt)
         VALUES ($1, $2, $3, $4::json)",
    )
    .bind::<Bytea, _>(RUNNER)
    .bind::<Bytea, _>(stream)
    .bind::<BigInt, _>(number)
    .bind::<Text, _>(json)
    .execute(&mut db.connection())
    .unwrap();
}

#[test]
fn a_cursor_claim_is_exclusive_and_receipts_follow_insert_order_across_streams() {
    let db = database();
    seed_runner(&db);
    assert_eq!(
        db.write(|q| q.runners_with_pending_receipts()),
        Vec::<Vec<u8>>::new()
    );
    store_receipt(&db, b"z", 1, r#"{"event_number": 1}"#);
    store_receipt(&db, b"a", 1, r#"{"event_number": 2}"#);
    let first = db.write(|q| {
        assert_eq!(q.runners_with_pending_receipts()?, [RUNNER]);
        assert_eq!(
            q.claim_runner_receipt_cursor(RUNNER)?,
            Some(ReceiptCursor {
                receipt_id: 0,
                sandbox_id: SANDBOX,
                branch_id: branch(1).id,
                project_id: PROJECT,
            })
        );
        let rows = q.runner_receipts_after(RUNNER, 0, 1)?;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].json.0, r#"{"event_number": 1}"#);
        q.advance_runner_receipt_cursor(RUNNER, rows[0].id)?;
        Ok(rows[0].id)
    });
    let mut blocker = db.connection();
    blocker
        .transaction::<_, diesel::result::Error, _>(|connection| {
            diesel::sql_query("SELECT 1 FROM agent_runner_cursors WHERE runner_id = $1 FOR UPDATE")
                .bind::<Bytea, _>(RUNNER)
                .execute(connection)?;
            assert_eq!(db.write(|q| q.claim_runner_receipt_cursor(RUNNER)), None);
            Ok(())
        })
        .unwrap();
    db.write(|q| {
        assert_eq!(
            q.claim_runner_receipt_cursor(RUNNER)?.unwrap().receipt_id,
            first
        );
        let rows = q.runner_receipts_after(RUNNER, first, 2)?;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].json.0, r#"{"event_number": 2}"#);
        q.advance_runner_receipt_cursor(RUNNER, rows[0].id)?;
        assert!(q.runners_with_pending_receipts()?.is_empty());
        Ok(())
    });
}

#[test]
fn children_keep_their_stream_parent_and_session_and_turn_locks_stay_in_the_sandbox() {
    let db = database();
    seed_runner(&db);
    let session = branch(1).session;
    let foreign = Uuid::from_u128(2002);
    db.write(|q| {
        running(q, 2, branch(2), 0)?;
        turn(q, TURN.as_u128(), session, SANDBOX, 0, 10)?;
        turn(
            q,
            foreign.as_u128(),
            branch(2).session,
            Uuid::from_u128(1002),
            0,
            10,
        )?;
        assert_eq!(
            q.agent_branch_session_ids(branch(1).id)?,
            [session, SECOND_SESSION]
        );
        assert_eq!(
            q.lock_agent_projection_turns(SANDBOX, &[foreign, TURN])?,
            [ProjectionTurn {
                id: TURN,
                session_id: session,
                ended: false
            }]
        );
        let first = RunnerChildThread {
            stream_id: "first".into(),
            thread_id: "child".into(),
            parent_thread: session.to_string(),
            session_id: session,
            session_turn_id: TURN,
        };
        let second = RunnerChildThread {
            stream_id: "second".into(),
            parent_thread: "other-child".into(),
            ..first.clone()
        };
        q.insert_runner_child_thread(RUNNER, &first)?;
        q.insert_runner_child_thread(RUNNER, &second)?;
        let mut children = q.runner_child_threads(RUNNER)?;
        children.sort_by(|left, right| left.stream_id.cmp(&right.stream_id));
        assert_eq!(children, [first, second]);
        Ok(())
    });
}

#[test]
fn an_end_releases_only_unused_messages_and_a_warning_matches_its_assignment() {
    let db = database();
    let session = branch(1).session;
    let ids = [701, 702, 703].map(Uuid::from_u128);
    let replacement = Uuid::from_u128(2002);
    db.write(|q| {
        for id in ids {
            message(q, session, id.as_u128(), 0)?;
        }
        assert_eq!(q.assign_agent_session_messages(session, &ids, TURN)?, 3);
        assert_eq!(
            q.release_unused_agent_messages(session, TURN, &[ids[0]], None)?,
            2
        );
        assert_eq!(
            q.waiting_agent_session_messages(session)?
                .iter()
                .map(|message| message.id)
                .collect::<Vec<_>>(),
            ids[1..],
        );
        assert_eq!(
            q.assign_agent_session_messages(session, &ids[1..], replacement)?,
            2
        );
        assert!(!q.wait_again_agent_message(session, ids[1], TURN)?);
        assert!(q.wait_again_agent_message(session, ids[1], replacement)?);
        assert_eq!(
            q.release_unused_agent_messages(session, replacement, &[], Some(time(3)))?,
            1
        );
        assert!(!q.wait_again_agent_message(session, ids[2], replacement)?);
        let waiting = q.waiting_agent_session_messages(session)?;
        assert_eq!(
            waiting.iter().map(|message| message.id).collect::<Vec<_>>(),
            [ids[1]]
        );
        Ok(())
    });
}

#[test]
fn a_report_updates_only_its_current_sandbox_and_a_new_sandbox_starts_at_zero() {
    let db = database();
    let branch = branch(1);
    db.write(|q| {
        running(q, 1, branch, 0)?;
        assert!(q.set_agent_branch_commits(branch.id, SANDBOX, 5)?);
        assert!(!q.set_agent_branch_commits(branch.id, SANDBOX, 5)?);
        assert_eq!(q.agent_branch_read(PROJECT, branch.id)?.unwrap().commits, 5);
        assert!(q.end_agent_branch_sandbox(SANDBOX, time(1), SandboxEndCause::Lost, TURN)?);
        let replacement = new_sandbox(2, branch, time(2));
        assert!(q.insert_agent_branch_sandbox(&replacement)?);
        assert!(!q.set_agent_branch_commits(branch.id, SANDBOX, 8)?);
        assert_eq!(q.agent_branch_read(PROJECT, branch.id)?.unwrap().commits, 0);
        assert!(q.set_agent_branch_commits(branch.id, replacement.id, 2)?);
        assert_eq!(q.agent_branch_read(PROJECT, branch.id)?.unwrap().commits, 2);
        Ok(())
    });
}

#[test]
fn dispatch_lists_the_oldest_eligible_messages_and_ignores_leftover_steers() {
    let db = database();
    let one = branch(1);
    let two = branch(2);
    let three = branch(3);
    db.write(|q| {
        running(q, 1, one, 0)?;
        running(q, 2, two, 0)?;
        assert!(q.insert_agent_branch_sandbox(&new_sandbox(3, three, time(0)))?);
        message(q, three.session, 701, 0)?;
        message(q, one.session, 702, 4)?;
        message(q, two.session, 703, 3)?;
        message(q, SECOND_SESSION, 704, 2)?;
        turn(q, TURN.as_u128(), one.session, SANDBOX, 1, 6)?;
        let start = format!("turn-{TURN}");
        let steer = format!("message-{}-{TURN}", Uuid::from_u128(705));
        let mut command = NewRunnerCommand {
            sandbox_id: SANDBOX,
            command_id: start.clone(),
            turn_id: TURN.to_string(),
            secret_key_id: "key".into(),
            sealed: vec![1],
            created_at: time(1),
        };
        assert!(q.queue_agent_runner_command(&command)?);
        command.command_id.clone_from(&steer);
        assert!(q.queue_agent_runner_command(&command)?);
        let candidates = |q: &mut dyn Queries, at| -> Result<Vec<Uuid>> {
            Ok(q.agent_dispatch_candidates(time(at))?
                .iter()
                .map(|row| row.session)
                .collect::<Vec<_>>())
        };
        assert_eq!(candidates(q, 6)?, [SECOND_SESSION, two.session]);
        q.delete_projected_runner_commands(SANDBOX, &[], &[start])?;
        assert_eq!(candidates(q, 5)?, [SECOND_SESSION, two.session]);
        assert_eq!(
            candidates(q, 6)?,
            [SECOND_SESSION, two.session, one.session]
        );
        assert_eq!(
            q.waiting_agent_runner_commands(SANDBOX)?[0].command_id,
            steer
        );
        q.delete_projected_runner_commands(SANDBOX, &[TURN.to_string()], &[])?;
        assert!(q.waiting_agent_runner_commands(SANDBOX)?.is_empty());
        Ok(())
    });
}

#[test]
fn runner_text_preserves_nul_in_the_session_log() {
    let db = database();
    let session = branch(1).session;
    db.write(|q| {
        let text = SessionEventKind::Text(TextEvent {
            turn_id: TURN.to_string(),
            thread: None,
            message_id: "reply".into(),
            text: "before\0after".into(),
        });
        let sequence = q
            .append_agent_session_event(session, time(1), &text)
            .map(|event| event.sequence)
            .map_err(|error| format!("{error:?}"));
        assert_eq!(sequence, Ok(1));
        let kinds: Vec<_> = q
            .agent_session_events(session, 0, 2)?
            .into_iter()
            .map(|event| event.kind)
            .collect();
        assert_eq!(kinds, [text]);
        Ok(())
    });
}
