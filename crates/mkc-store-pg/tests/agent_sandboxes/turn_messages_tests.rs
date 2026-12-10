//! Waiting messages and their lifecycle against a migrated Postgres schema.

use std::slice::from_ref;

use mkc_domain::values::{AgentEffort, AgentModel};
use mkc_store_interface::agent_session_events::TurnEndState;
use mkc_store_interface::agent_session_messages::{SessionMessage, UnconsumedMessages};
use mkc_store_interface::agent_sessions::{SessionActivity, SessionEventKind};
use mkc_store_interface::agent_turns::{NewAgentTurn, TurnStopCause};
use uuid::Uuid;

use super::activity_tests::{running, turn};
use super::support::{PROJECT, SECOND_SESSION, branch, database, new_sandbox, starter, time};

fn message(id: u128, body: &str) -> SessionMessage {
    SessionMessage {
        id: Uuid::from_u128(id),
        body: body.into(),
        model: AgentModel::Haiku,
        effort: AgentEffort::Low,
    }
}

fn event(message: &SessionMessage) -> SessionEventKind {
    SessionEventKind::Message {
        actor: starter(),
        message_id: message.id,
        body: message.body.clone(),
        model: message.model,
        effort: message.effort,
    }
}

#[test]
fn messages_wait_in_event_order_until_assigned_or_dropped() {
    let db = database();
    let session = branch(1).session;
    let old = message(802, "Oldest");
    let new = message(801, "Newest");
    let turn = Uuid::from_u128(811);
    db.write(|queries| {
        queries.append_agent_session_event(session, time(0), &event(&old))?;
        queries.append_agent_session_event(session, time(0), &event(&new))?;
        assert_eq!(
            queries.waiting_agent_session_messages(session)?,
            [old.clone(), new.clone()]
        );
        assert_eq!(
            queries.assign_agent_session_messages(session, &[old.id], turn)?,
            1
        );
        assert_eq!(
            queries.assign_agent_session_messages(session, &[old.id], turn)?,
            0
        );
        assert_eq!(
            queries.waiting_agent_session_messages(session)?.as_slice(),
            from_ref(&new)
        );
        assert_eq!(
            queries.drop_waiting_agent_session_messages(session, time(1))?,
            1
        );
        assert_eq!(
            queries.drop_waiting_agent_session_messages(session, time(2))?,
            0
        );
        assert_eq!(
            queries.assign_agent_session_messages(session, &[new.id], turn)?,
            0
        );
        assert_eq!(queries.waiting_agent_session_messages(session)?, []);
        Ok(())
    });
}

#[test]
fn branch_drop_clears_waiting_messages_of_each_session_of_that_branch() {
    let db = database();
    let one = branch(1);
    let two = branch(2);
    let other = message(813, "Other branch");
    db.write(|queries| {
        for (session, message) in [
            (one.session, message(812, "First session")),
            (SECOND_SESSION, message(811, "Second session")),
            (two.session, other.clone()),
        ] {
            queries.append_agent_session_event(session, time(0), &event(&message))?;
        }
        assert_eq!(
            queries.drop_waiting_agent_branch_messages(one.id, time(1))?,
            2
        );
        assert_eq!(queries.waiting_agent_session_messages(one.session)?, []);
        assert_eq!(queries.waiting_agent_session_messages(SECOND_SESSION)?, []);
        assert_eq!(
            queries
                .waiting_agent_session_messages(two.session)?
                .as_slice(),
            from_ref(&other)
        );
        Ok(())
    });
}

#[test]
fn session_activity_distinguishes_waiting_running_and_stopping() {
    let db = database();
    let one = branch(1);
    let sandbox = new_sandbox(1, one, time(0));
    let turn = Uuid::from_u128(803);
    let message = message(804, "Work");
    db.write(|queries| {
        assert_eq!(
            queries
                .agent_session(PROJECT, one.session, time(0))?
                .unwrap()
                .activity,
            SessionActivity::Idle
        );
        queries.append_agent_session_event(one.session, time(0), &event(&message))?;
        assert_eq!(
            queries
                .agent_session(PROJECT, one.session, time(0))?
                .unwrap()
                .activity,
            SessionActivity::Waiting
        );
        assert!(queries.insert_agent_branch_sandbox(&sandbox)?);
        queries.insert_agent_turn(&NewAgentTurn {
            id: turn,
            session_id: one.session,
            sandbox_id: sandbox.id,
            model: AgentModel::Haiku,
            effort: AgentEffort::Low,
            stop_cause: None,
            login_id: "login".to_owned(),
            token_digest: "digest-803".to_owned(),
            started_at: time(1),
            expires_at: time(5),
            github_grant_id: None,
        })?;
        let listed = queries.agent_sessions(PROJECT, one.name, None, 10, time(2))?;
        let activity = listed
            .iter()
            .find(|row| row.start.id == one.session)
            .unwrap()
            .activity;
        assert_eq!(activity, SessionActivity::Running);
        assert_eq!(
            queries
                .agent_session(PROJECT, one.session, time(5))?
                .unwrap()
                .activity,
            SessionActivity::Running
        );
        assert!(queries.set_agent_turn_stop_cause(turn, TurnStopCause::Member)?);
        assert_eq!(
            queries
                .agent_session(PROJECT, one.session, time(2))?
                .unwrap()
                .activity,
            SessionActivity::Stopping
        );
        assert_eq!(
            queries
                .agent_session(PROJECT, one.session, time(5))?
                .unwrap()
                .activity,
            SessionActivity::Stopping
        );
        assert_eq!(
            queries
                .end_agent_turn(turn, time(6))?
                .map(|row| row.session_id),
            Some(one.session)
        );
        assert_eq!(
            queries
                .agent_session(PROJECT, one.session, time(6))?
                .unwrap()
                .activity,
            SessionActivity::Waiting
        );
        assert_eq!(
            queries.drop_waiting_agent_session_messages(one.session, time(6))?,
            1
        );
        assert_eq!(
            queries
                .agent_session(PROJECT, one.session, time(6))?
                .unwrap()
                .activity,
            SessionActivity::Idle
        );
        Ok(())
    });
}

#[test]
fn an_end_releases_only_unused_messages_and_a_warning_matches_its_assignment() {
    let db = database();
    let one = branch(1);
    let session = one.session;
    let first_turn = Uuid::from_u128(2001);
    let sandbox = new_sandbox(1, one, time(0)).id;
    let ids = [701, 702, 703].map(Uuid::from_u128);
    let replacement = Uuid::from_u128(2002);
    db.write(|q| {
        running(q, 1, one, 0)?;
        turn(q, first_turn.as_u128(), session, sandbox, 0, 10)?;
        turn(q, replacement.as_u128(), session, sandbox, 0, 10)?;
        for id in ids {
            q.append_agent_session_event(session, time(0), &event(&message(id.as_u128(), "Work")))?;
        }
        assert_eq!(
            q.assign_agent_session_messages(session, &ids, first_turn)?,
            3
        );
        assert_eq!(
            q.settle_agent_turn_messages(
                session,
                first_turn,
                UnconsumedMessages::Ended {
                    consumed: &[ids[0]],
                    state: TurnEndState::Finished
                },
                time(2)
            )?,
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
        let refused = UnconsumedMessages::Refused(ids[1]);
        assert_eq!(
            q.settle_agent_turn_messages(session, first_turn, refused, time(2))?,
            0
        );
        assert_eq!(
            q.settle_agent_turn_messages(session, replacement, refused, time(2))?,
            1
        );
        assert_eq!(
            q.settle_agent_turn_messages(
                session,
                replacement,
                UnconsumedMessages::Ended {
                    consumed: &[],
                    state: TurnEndState::Failed
                },
                time(3)
            )?,
            1
        );
        assert_eq!(
            q.settle_agent_turn_messages(
                session,
                replacement,
                UnconsumedMessages::Refused(ids[2]),
                time(4)
            )?,
            0
        );
        let waiting = q.waiting_agent_session_messages(session)?;
        assert_eq!(
            waiting.iter().map(|message| message.id).collect::<Vec<_>>(),
            [ids[1]]
        );
        Ok(())
    });
}
