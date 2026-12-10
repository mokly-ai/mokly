//! Turn and message writes inside the sandbox worker's pause and end transactions.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_agent_sandboxes::turns::SandboxTurns;
use mkc_store_interface::agent_sandboxes::UnpausedSandbox;
use mkc_store_interface::agent_session_events::TurnEndCause;
use mkc_store_interface::agent_turns::TurnStopCause;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use tokio::sync::Notify;
use uuid::Uuid;

use crate::agent_runners::RunnerCommands;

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
        self.settle(queries, &sandboxes, &branches, at, TurnEndCause::Minutes)
    }

    fn sandbox_ended(
        &self,
        queries: &mut dyn Queries,
        sandbox: Uuid,
        branch: Uuid,
        at: DateTime<Utc>,
    ) -> Result<()> {
        self.settle(queries, &[sandbox], &[branch], at, TurnEndCause::Sandbox)
    }
}

impl SandboxTurnActions {
    fn settle(
        &self,
        queries: &mut dyn Queries,
        sandboxes: &[Uuid],
        branches: &[Uuid],
        at: DateTime<Utc>,
        cause: TurnEndCause,
    ) -> Result<()> {
        let turns = queries.unended_agent_sandbox_turns(sandboxes)?;
        let needs_stop: Vec<_> = turns
            .iter()
            .filter(|turn| cause == TurnEndCause::Minutes && turn.stop_cause.is_none())
            .copied()
            .collect();
        for turn in &needs_stop {
            stops::queue(queries, self.commands.as_ref(), *turn)?;
        }
        let ids: Vec<_> = turns.iter().map(|turn| turn.id).collect();
        queries.lock_unended_agent_turns(&ids)?;
        for turn in needs_stop {
            stops::record_cause(queries, turn.id, TurnStopCause::Minutes)?;
        }
        queries.lock_agent_branch_sessions(branches)?;
        for turn in turns {
            lifecycle::end(queries, turn.id, cause, at)?;
        }
        for branch in branches {
            queries.drop_waiting_agent_branch_messages(*branch, at)?;
        }
        Ok(())
    }
}
