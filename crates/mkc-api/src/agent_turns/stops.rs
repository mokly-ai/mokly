//! Queue a stop before writing the turn's first cause under its record lock.

use mkc_store_interface::agent_turns::{AgentTurnLocation, RunningAgentTurn, TurnStopCause};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::agent_runners::RunnerCommands;

use super::commands::TurnCommands;

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/agent_turns/stops] the queued stop's turn changed")]
struct TurnChanged;

/// Lock the workspace and its branch's current record before reading the turn again.
pub(super) fn lock_current(
    queries: &mut dyn Queries,
    candidate: AgentTurnLocation,
) -> Result<Option<AgentTurnLocation>> {
    if queries
        .lock_agent_session_plan(candidate.workspace)?
        .is_none()
    {
        return Ok(None);
    }
    let record = queries.lock_agent_branch_sandbox(candidate.branch)?;
    if !record.is_some_and(|record| record.id == candidate.turn.sandbox_id) {
        return Ok(None);
    }
    queries.unended_agent_turn(candidate.turn.id)
}

pub(super) fn request(
    queries: &mut dyn Queries,
    commands: &dyn RunnerCommands,
    turn: RunningAgentTurn,
    cause: TurnStopCause,
) -> Result<bool> {
    if turn.stop_cause.is_some() {
        return Ok(false);
    }
    queue(queries, commands, turn)?;
    record_cause(queries, turn.id, cause)?;
    Ok(true)
}

/// Queue every command of a batch before the batch takes any turn locks.
pub(super) fn queue(
    queries: &mut dyn Queries,
    commands: &dyn RunnerCommands,
    turn: RunningAgentTurn,
) -> Result<()> {
    let command = TurnCommands {
        session: turn.session_id,
        turn: turn.id,
    };
    commands
        .queue(queries, turn.sandbox_id, command.stop()?)
        .context("queue turn stop command")?;
    Ok(())
}

pub(super) fn record_cause(
    queries: &mut dyn Queries,
    turn: Uuid,
    cause: TurnStopCause,
) -> Result<()> {
    if !queries.set_agent_turn_stop_cause(turn, cause)? {
        return Err(Error::internal(TurnChanged));
    }
    Ok(())
}
