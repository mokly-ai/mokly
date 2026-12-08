//! Durable turn-token records used by the model gateway.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use uuid::Uuid;

use crate::error::Result;

/// One turn token and the login selected for that turn.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NewAgentTurn {
    /// Turn identity used by the runner protocol.
    pub id: Uuid,
    /// Session that owns the turn.
    pub session_id: Uuid,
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

/// The workspace and the member that pay for the Mokly credits of a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AgentTurnPayer {
    /// Workspace of the project in which the turn runs.
    pub workspace: OrganizationId,
    /// Starter of the turn's session, who sends each of its messages.
    pub starter: UserId,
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
    /// Mark a turn ended when it has not already ended.
    fn end_agent_turn(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<()>;
}
