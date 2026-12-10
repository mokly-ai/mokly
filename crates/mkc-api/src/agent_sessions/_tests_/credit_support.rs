//! Stored turns, refused starts and ledger entries for the HTTP credit tests.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_store_interface::agent_session_events::{TurnEndEvent, TurnEndState, TurnError, TurnEvent};
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::agent_usage::{
    AgentChargeSplit, AgentModelUsage, AgentUsageEntry, AgentUsageSource,
};
use serde_json::Value;
use uuid::Uuid;

use super::fixture_records::{id, now};
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, get, one, sessions};
use super::turn_stop_support::write;

pub(super) fn seed_turn(
    fixture: &Fixture,
    session: &Value,
    number: u128,
    login: &str,
    started_at: DateTime<Utc>,
) -> NewAgentTurn {
    let sandbox = fixture.sandbox(id(&session["agentBranchId"])).unwrap();
    let turn = NewAgentTurn {
        id: Uuid::from_u128(number),
        session_id: id(&session["id"]),
        sandbox_id: sandbox.id,
        model: Default::default(),
        effort: Default::default(),
        stop_cause: None,
        login_id: login.into(),
        token_digest: format!("credits-test-turn-{number}"),
        started_at,
        expires_at: started_at + TimeDelta::hours(1),
        github_grant_id: None,
    };
    write(fixture, |queries| queries.insert_agent_turn(&turn));
    turn
}

pub(super) fn end_turn(fixture: &Fixture, turn: &NewAgentTurn, at: DateTime<Utc>) {
    write(fixture, |queries| {
        assert!(queries.end_agent_turn(turn.id, at)?.is_some());
        Ok(())
    });
}

/// Record the failed turn events and assign the waiting message as dispatch does.
pub(super) fn record_refused_start(fixture: &Fixture, session: &Value, at: DateTime<Utc>) {
    let session = id(&session["id"]);
    let turn_id = Uuid::from_u128(904);
    write(fixture, |queries| {
        let waiting = queries.waiting_agent_session_messages(session)?;
        let first = waiting.first().unwrap();
        let message_ids = vec![first.id];
        assert_eq!(
            queries.assign_agent_session_messages(session, &message_ids, turn_id)?,
            1
        );
        queries.append_agent_session_event(
            session,
            at,
            &SessionEventKind::Turn(TurnEvent {
                turn_id,
                model: first.model,
                effort: first.effort,
                message_ids,
            }),
        )?;
        queries.append_agent_session_event(
            session,
            at,
            &SessionEventKind::TurnEnd(TurnEndEvent {
                turn_id: turn_id.to_string(),
                thread: None,
                state: TurnEndState::Failed,
                cause: None,
                duration_ms: 0,
                files: Vec::new(),
                omitted_file_count: 0,
                files_unavailable: true,
                error: Some(TurnError {
                    code: "login-required".into(),
                    message: "An agent login is required.".into(),
                }),
                end_reason: None,
            }),
        )?;
        Ok(())
    });
}

pub(super) fn record_team_use(
    fixture: &Fixture,
    turn: &NewAgentTurn,
    starter: Reader,
    number: u128,
    pool_nanocents: i64,
) {
    write(fixture, |queries| {
        assert!(queries.lock_agent_billing(WORKSPACE)?.is_some());
        assert!(queries.insert_agent_usage(&AgentUsageEntry {
            id: Uuid::from_u128(number),
            organization: WORKSPACE,
            occurred_at: now(),
            source: AgentUsageSource::Model(AgentModelUsage {
                turn_id: &turn.id.to_string(),
                login_id: &turn.login_id,
                payer: starter.id(),
                model: None,
                input_tokens: None,
                output_tokens: None,
                cache_read_tokens: None,
                cache_write_tokens: None,
                cache_write_1h_tokens: None,
                provider_usage: None,
                partial: false,
            }),
            cost_nanocents: pool_nanocents,
            split: AgentChargeSplit {
                pool_nanocents,
                ..Default::default()
            },
        })?);
        Ok(())
    });
}

pub(super) async fn assert_credits(
    fixture: &Fixture,
    reader: Reader,
    session: &Value,
    expected: Value,
) {
    let read = fixture
        .response(get(Some(reader), &one(PROJECT, session)), 200)
        .await;
    assert_eq!(
        read.get("credits"),
        Some(&expected),
        "session read for {}",
        reader.name()
    );
    let list = format!(
        "{}?branch={}",
        sessions(PROJECT),
        session["branch"].as_str().unwrap()
    );
    let page = fixture.response(get(Some(reader), &list), 200).await;
    let row = page["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["id"] == session["id"])
        .unwrap();
    assert_eq!(
        row.get("credits"),
        Some(&expected),
        "session list for {}",
        reader.name()
    );
}
