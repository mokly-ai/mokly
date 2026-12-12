//! Durable turn-token records used by the model gateway.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{AgentEffort, AgentModel};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::agent_receipt_projection::RunnerReceiptJson;
use crate::error::Result;

/// One turn token and the login selected for that turn.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewAgentTurn {
    /// Turn identity used by the runner protocol.
    pub id: Uuid,
    /// Session that owns the turn.
    pub session_id: Uuid,
    /// The sandbox record that runs the turn.
    pub sandbox_id: Uuid,
    /// The model of the turn's first message.
    pub model: AgentModel,
    /// The effort of the turn's first message.
    pub effort: AgentEffort,
    /// The first stop cause, absent when no stop has been requested.
    pub stop_cause: Option<TurnStopCause>,
    /// Login identity carried by the token claims.
    pub login_id: String,
    /// Unpadded base64url SHA-256 digest of the signed token.
    pub token_digest: String,
    /// Time at which the turn started.
    pub started_at: DateTime<Utc>,
    /// Time at which the token stops authorizing requests.
    pub expires_at: DateTime<Utc>,
    /// The starter's GitHub grant, when the starter had a usable one.
    pub github_grant_id: Option<Uuid>,
}

/// The first stop requested for a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TurnStopCause {
    /// The session starter stopped the turn.
    Member,
    /// The turn reached its time limit.
    TimeLimit,
    /// The workspace ran out of sandbox minutes.
    Minutes,
    /// The payer ran out of Mokly credits.
    Credits,
}

/// A session turn whose end is absent. The query that reads it sets the expiry rule.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RunningAgentTurn {
    /// The turn ID.
    pub id: Uuid,
    /// The session ID that the runner uses as its thread ID.
    pub session_id: Uuid,
    /// The sandbox record that runs the turn.
    pub sandbox_id: Uuid,
    /// The first stop cause, when a stop was requested.
    pub stop_cause: Option<TurnStopCause>,
}

/// The facts of a turn whose end was just stored.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EndedAgentTurn {
    /// The session whose log records the end.
    pub session_id: Uuid,
    /// The time the turn started.
    pub started_at: DateTime<Utc>,
    /// The first stop cause, when a stop was requested.
    pub stop_cause: Option<TurnStopCause>,
}

/// The receipt of the turn end that the log published, with the turn's sandbox facts.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AgentTurnEndReceipt {
    /// The full receipt, as stored by the runner receiver.
    pub receipt: RunnerReceiptJson,
    /// The sandbox record that ran the turn.
    pub sandbox_id: Uuid,
    /// Whether that sandbox record has ended.
    pub sandbox_ended: bool,
}

/// The workspace and the member that pay for the Mokly credits of a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AgentTurnPayer {
    /// Workspace of the project in which the turn runs.
    pub workspace: OrganizationId,
    /// Starter of the turn's session, who sends each of its messages.
    pub starter: UserId,
}

/// The workspace, sandbox branch and deadlines of an unended turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AgentTurnLocation {
    /// Workspace that a stop must lock first.
    pub workspace: OrganizationId,
    /// Agent branch whose current record can deliver a stop.
    pub branch: Uuid,
    /// Turn whose end is absent.
    pub turn: RunningAgentTurn,
    /// Time at which the turn started.
    pub started_at: DateTime<Utc>,
    /// Time at which the token expires.
    pub expires_at: DateTime<Utc>,
}

/// Queries for turn-token records.
#[unimock::unimock(api = AgentTurnsMock)]
pub trait AgentTurns {
    /// Insert the one token record for a turn.
    fn insert_agent_turn(&mut self, turn: &NewAgentTurn) -> Result<()>;
    /// Check the token digest and that the turn is still running.
    fn agent_turn_permits(&mut self, id: Uuid, token_digest: &str) -> Result<bool>;
    /// Read the payer of a turn, or `None` for an unknown turn.
    ///
    /// It returns the payer of a revoked or ended turn too, because the usage
    /// sink charges answers that end after their turn.
    fn agent_turn_payer(&mut self, id: Uuid) -> Result<Option<AgentTurnPayer>>;
    /// Revoke a matching token when it has not already been revoked.
    fn revoke_agent_turn(&mut self, id: Uuid, token_digest: &str, at: DateTime<Utc>) -> Result<()>;
    /// Read the newest unended, unexpired turn of the session.
    fn running_agent_turn(
        &mut self,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<Option<RunningAgentTurn>>;
    /// Lock the named turn, returning it while it remains unended and unexpired.
    fn lock_running_agent_turn(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
    ) -> Result<Option<RunningAgentTurn>>;
    /// Locate an unended turn, including one whose token expired.
    fn unended_agent_turn(&mut self, id: Uuid) -> Result<Option<AgentTurnLocation>>;
    /// Read unended turns with expired tokens or an old enough start and no stop cause.
    fn agent_turns_due(
        &mut self,
        started_by: DateTime<Utc>,
        at: DateTime<Utc>,
    ) -> Result<Vec<AgentTurnLocation>>;
    /// Read unended turns of the given sandbox records in turn ID order, including expired ones.
    fn unended_agent_sandbox_turns(&mut self, sandboxes: &[Uuid]) -> Result<Vec<RunningAgentTurn>>;
    /// Whether the runner's queue still holds a start command for a turn of the session.
    fn agent_session_turn_awaits_end(&mut self, session: Uuid) -> Result<bool>;
    /// Set the cause on an unended turn that has none, returning whether it changed.
    fn set_agent_turn_stop_cause(&mut self, id: Uuid, cause: TurnStopCause) -> Result<bool>;
    /// Mark a turn ended once, returning its facts when this write ended it.
    fn end_agent_turn(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<Option<EndedAgentTurn>>;
    /// Record the receipt in the transaction that publishes a main turn's runner end.
    fn record_agent_turn_end_receipt(
        &mut self,
        turn: Uuid,
        runner: &[u8],
        receipt_id: i64,
    ) -> Result<()>;
    /// Read the receipt of the published runner end of this session turn, with its sandbox facts.
    fn agent_turn_end_receipt(
        &mut self,
        session: Uuid,
        turn: Uuid,
    ) -> Result<Option<AgentTurnEndReceipt>>;
}
