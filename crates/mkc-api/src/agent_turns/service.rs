//! Transactional turn actions shared by the session routes and workers.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_billing::agent_usage::AgentPool;
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::agent_session_events::TurnEvent;
use mkc_store_interface::agent_session_messages::SessionMessage;
use mkc_store_interface::agent_sessions::SessionStart;
use mkc_store_interface::agent_turns::{AgentTurnLocation, RunningAgentTurn, TurnStopCause};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::agent_runners::RunnerCommands;
use crate::agent_sessions::admission::TurnAdmission;
use crate::error::{ApiErrorResultExt, Result};
use crate::model_gateway::issuer::TurnCredentialIssuer;

use super::login::TurnPayer;
use super::{lifecycle, sandbox_stops, stops};

/// The start of a listed set of messages on a locked, running sandbox record.
#[expect(
    unreachable_pub,
    reason = "Unimock exposes this type in its associated types."
)]
pub struct StartTurn<'a> {
    /// Current admission of the session's starter.
    pub(crate) _admission: TurnAdmission,
    pub(crate) id: Uuid,
    pub(crate) sandbox: Uuid,
    pub(crate) session: &'a SessionStart,
    /// Whether to insert the new session after queueing the commands.
    pub(crate) new_session: bool,
    pub(crate) at: DateTime<Utc>,
    pub(crate) login: TurnLogin,
    pub(crate) first: &'a SessionMessage,
    pub(crate) later: &'a [SessionMessage],
}

/// How a send uses the session's turn or its branch sandbox.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[expect(
    unreachable_pub,
    reason = "Unimock exposes this type in its associated types."
)]
pub enum SendTarget {
    Wait,
    Start(Uuid),
    Steer(RunningAgentTurn),
}

/// Apply turn policy and queue commands inside the caller's transaction.
#[cfg_attr(test, unimock::unimock(api = AgentTurnServiceMock))]
pub(crate) trait AgentTurnService: Send + Sync {
    /// Pick the login at the start of waiting work. No Mokly key means no login.
    fn select_login(
        &self,
        queries: &mut dyn Queries,
        payer: TurnPayer,
    ) -> Result<Option<TurnLogin>>;
    /// Pick an available login for a send or a session start.
    fn admit_login(
        &self,
        queries: &mut dyn Queries,
        payer: TurnPayer,
        pool: &AgentPool,
        at: DateTime<Utc>,
    ) -> Result<TurnLogin>;
    /// Decide whether a send steers, starts or waits after the current record is locked.
    fn send_target(
        &self,
        queries: &mut dyn Queries,
        running_sandbox: Option<Uuid>,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<SendTarget>;
    /// Queue all commands and insert the turn under the caller's record lock.
    /// The caller then appends any new message, assigns messages and appends the turn event.
    fn start(&self, queries: &mut dyn Queries, start: &StartTurn<'_>) -> Result<TurnEvent>;
    /// Assign the queued messages and append the turn event under the session lock.
    fn record_start(
        &self,
        queries: &mut dyn Queries,
        session: Uuid,
        at: DateTime<Utc>,
        turn: TurnEvent,
    ) -> Result<()>;
    /// Queue a message and lock its running turn before the caller writes the session log.
    fn steer(
        &self,
        queries: &mut dyn Queries,
        turn: RunningAgentTurn,
        message: &SessionMessage,
        at: DateTime<Utc>,
    ) -> Result<()>;
    /// Queue a stop and set the first stop cause while the caller holds the record lock.
    fn stop(
        &self,
        queries: &mut dyn Queries,
        turn: RunningAgentTurn,
        cause: TurnStopCause,
    ) -> Result<bool>;
    /// Project accepted receipts and settle an expired turn under its sandbox record lock.
    fn end_expired(
        &self,
        queries: &mut dyn Queries,
        turn: AgentTurnLocation,
        at: DateTime<Utc>,
    ) -> Result<()>;
}

/// The turn service composed with the shared command writer and model gateway.
pub(crate) struct DatabaseAgentTurns {
    pub(crate) issuer: Arc<dyn TurnCredentialIssuer>,
    pub(crate) entitlements: Arc<dyn Entitlements>,
    pub(crate) commands: Arc<dyn RunnerCommands>,
}

impl AgentTurnService for DatabaseAgentTurns {
    fn select_login(
        &self,
        queries: &mut dyn Queries,
        payer: TurnPayer,
    ) -> Result<Option<TurnLogin>> {
        self.select(queries, payer)
    }

    fn admit_login(
        &self,
        queries: &mut dyn Queries,
        payer: TurnPayer,
        pool: &AgentPool,
        at: DateTime<Utc>,
    ) -> Result<TurnLogin> {
        self.admit(queries, payer, pool, at)
    }

    fn send_target(
        &self,
        queries: &mut dyn Queries,
        running_sandbox: Option<Uuid>,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<SendTarget> {
        let Some(sandbox) = running_sandbox else {
            return Ok(SendTarget::Wait);
        };
        if let Some(turn) = queries
            .running_agent_turn(session, at)
            .context("read the running turn")?
            && turn.sandbox_id == sandbox
            && turn.stop_cause.is_none()
        {
            return Ok(SendTarget::Steer(turn));
        }
        if queries
            .agent_session_turn_awaits_end(session)
            .context("check for an earlier turn at the runner")?
        {
            Ok(SendTarget::Wait)
        } else {
            Ok(SendTarget::Start(sandbox))
        }
    }

    fn start(&self, queries: &mut dyn Queries, start: &StartTurn<'_>) -> Result<TurnEvent> {
        self.queue_start(queries, start)
    }

    fn record_start(
        &self,
        queries: &mut dyn Queries,
        session: Uuid,
        at: DateTime<Utc>,
        turn: TurnEvent,
    ) -> Result<()> {
        lifecycle::record_start(queries, session, at, turn)
    }

    fn steer(
        &self,
        queries: &mut dyn Queries,
        turn: RunningAgentTurn,
        message: &SessionMessage,
        at: DateTime<Utc>,
    ) -> Result<()> {
        self.queue_steer(queries, turn, message, at)
    }

    fn stop(
        &self,
        queries: &mut dyn Queries,
        turn: RunningAgentTurn,
        cause: TurnStopCause,
    ) -> Result<bool> {
        Ok(stops::request(
            queries,
            self.commands.as_ref(),
            turn,
            cause,
        )?)
    }

    fn end_expired(
        &self,
        queries: &mut dyn Queries,
        turn: AgentTurnLocation,
        at: DateTime<Utc>,
    ) -> Result<()> {
        Ok(sandbox_stops::expired(
            queries,
            self.commands.as_ref(),
            turn,
            at,
        )?)
    }
}

#[cfg(test)]
#[path = "_tests_/service_tests.rs"]
mod tests;
