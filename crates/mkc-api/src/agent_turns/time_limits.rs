//! The minute pass for the turn cap and the expiry of turn tokens.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::Runtime;
use mkc_publications::build_worker::service::BuildShutdown;
use mkc_store_interface::agent_session_events::TurnEndCause;
use mkc_store_interface::agent_turns::{AgentTurnLocation, TurnStopCause};
use mkc_store_interface::store::{Queries, Store};

use crate::api_transaction;
use crate::error::Result;

use super::service::AgentTurnService;
use super::stops;

const TURN_CAP: TimeDelta = TimeDelta::hours(2);

/// Stop or end each due turn in its own transaction. Return whether a turn ended.
pub(crate) fn run(
    store: &dyn Store,
    runtime: &dyn Runtime,
    turns: &dyn AgentTurnService,
    shutdown: &BuildShutdown,
) -> Result<bool> {
    let at = runtime.now();
    let started_by = at
        .checked_sub_signed(TURN_CAP)
        .unwrap_or(DateTime::<Utc>::MIN_UTC);
    let candidates =
        api_transaction::run(store, true, "read turns due for a time limit", |queries| {
            Ok(queries.agent_turns_due(started_by, at)?)
        })?;
    let mut ended = false;
    for candidate in candidates {
        if shutdown.requested() {
            break;
        }
        let settled = api_transaction::run(
            store,
            false,
            "settle an agent turn's time limit",
            |queries| {
                if candidate.expires_at <= at {
                    end_expired(queries, turns, candidate, at)
                } else {
                    if let Some(current) = stops::lock_current(queries, candidate)?
                        && current.started_at <= started_by
                        && current.expires_at > at
                    {
                        turns.stop(queries, current.turn, TurnStopCause::TimeLimit)?;
                    }
                    Ok(false)
                }
            },
        );
        match settled {
            Ok(changed) => ended |= changed,
            Err(_) => {
                tracing::warn!(turn_id = %candidate.turn.id, "agent turn time limit pass could not settle a turn")
            }
        }
    }
    Ok(ended)
}

fn end_expired(
    queries: &mut dyn Queries,
    turns: &dyn AgentTurnService,
    candidate: AgentTurnLocation,
    at: DateTime<Utc>,
) -> Result<bool> {
    if queries
        .lock_agent_session_plan(candidate.workspace)?
        .is_none()
        || !queries.lock_agent_sandbox_record(candidate.turn.sandbox_id)?
    {
        return Ok(false);
    }
    if let Some(current) = queries.unended_agent_turn(candidate.turn.id)?
        && current.expires_at <= at
    {
        return turns.end(queries, current.turn.id, TurnEndCause::TimeLimit, at);
    }
    Ok(false)
}
