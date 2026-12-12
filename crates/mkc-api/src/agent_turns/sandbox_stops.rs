//! Finalize turns in the transaction that pauses, ends or locks their sandbox records.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_agent_sandboxes::turns::SandboxTurns;
use mkc_store_interface::agent_sandboxes::UnpausedSandbox;
use mkc_store_interface::agent_session_events::{TurnEndCause, TurnEndState};
use mkc_store_interface::agent_session_messages::UnconsumedMessages;
use mkc_store_interface::agent_turns::{AgentTurnLocation, RunningAgentTurn, TurnStopCause};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use tokio::sync::Notify;
use uuid::Uuid;

use crate::agent_runners::RunnerCommands;

use super::projection::catch_up;
use super::{lifecycle, stops};

pub(super) struct SandboxTurnActions {
    pub(super) dispatch_wake: Arc<Notify>,
    pub(super) commands: Arc<dyn RunnerCommands>,
}

impl SandboxTurns for SandboxTurnActions {
    fn sandbox_running(&self, _sandbox: Uuid) {
        self.dispatch_wake.notify_one();
    }

    fn minutes_spent(
        &self,
        queries: &mut dyn Queries,
        paused: &[UnpausedSandbox],
        at: DateTime<Utc>,
    ) -> Result<()> {
        let sandboxes: Vec<_> = paused.iter().map(|record| record.id).collect();
        let branches: Vec<_> = paused.iter().map(|record| record.agent_branch_id).collect();
        finalize(
            queries,
            self.commands.as_ref(),
            &sandboxes,
            &branches,
            End::Minutes,
            at,
        )
    }

    fn sandbox_ended(
        &self,
        queries: &mut dyn Queries,
        sandbox: Uuid,
        branch: Uuid,
        at: DateTime<Utc>,
    ) -> Result<()> {
        finalize(
            queries,
            self.commands.as_ref(),
            &[sandbox],
            &[branch],
            End::Record,
            at,
        )
    }
}

pub(super) fn expired(
    queries: &mut dyn Queries,
    commands: &dyn RunnerCommands,
    turn: AgentTurnLocation,
    at: DateTime<Utc>,
) -> Result<()> {
    let sandbox = turn.turn.sandbox_id;
    let record_ended = queries
        .agent_sandbox_binding(sandbox)?
        .is_some_and(|record| record.ended);
    finalize(
        queries,
        commands,
        &[sandbox],
        &[turn.branch],
        End::Expiry {
            turn: turn.turn.id,
            record_ended,
        },
        at,
    )
}

#[derive(Clone, Copy)]
enum End {
    Minutes,
    Record,
    Expiry { turn: Uuid, record_ended: bool },
}

impl End {
    fn cause(self) -> TurnEndCause {
        match self {
            Self::Minutes => TurnEndCause::Minutes,
            Self::Record => TurnEndCause::Sandbox,
            Self::Expiry { .. } => TurnEndCause::TimeLimit,
        }
    }

    fn stop_cause(self) -> Option<TurnStopCause> {
        match self {
            Self::Minutes => Some(TurnStopCause::Minutes),
            Self::Record => None,
            Self::Expiry { .. } => Some(TurnStopCause::TimeLimit),
        }
    }

    fn targets(self, turn: &RunningAgentTurn) -> bool {
        match self {
            Self::Expiry { turn: expired, .. } => turn.id == expired,
            _ => true,
        }
    }
}

fn finalize(
    queries: &mut dyn Queries,
    commands: &dyn RunnerCommands,
    sandboxes: &[Uuid],
    branches: &[Uuid],
    end: End,
    at: DateTime<Utc>,
) -> Result<()> {
    let runners = queries.lock_sandbox_receipt_runners(sandboxes)?;
    let turns: Vec<_> = queries
        .unended_agent_sandbox_turns(sandboxes)?
        .into_iter()
        .filter(|turn| end.targets(turn))
        .collect();
    if matches!(
        end,
        End::Minutes
            | End::Expiry {
                record_ended: false,
                ..
            }
    ) {
        for turn in &turns {
            stops::queue(queries, commands, *turn)?;
        }
    }

    catch_up::run(queries, &runners, sandboxes, branches, &turns, at)?;

    for turn in queries.unended_agent_sandbox_turns(sandboxes)? {
        if !end.targets(&turn) {
            continue;
        }
        if turn.stop_cause.is_none()
            && let Some(cause) = end.stop_cause()
        {
            stops::record_cause(queries, turn.id, cause)?;
        }
        if lifecycle::end(queries, turn.id, end.cause(), at)? {
            queries.settle_agent_turn_messages(
                turn.session_id,
                turn.id,
                UnconsumedMessages::Ended {
                    consumed: &[],
                    state: TurnEndState::Stopped,
                },
                at,
            )?;
        }
    }
    if matches!(end, End::Minutes | End::Record) {
        for branch in branches {
            queries.drop_waiting_agent_branch_messages(*branch, at)?;
        }
    }
    Ok(())
}
