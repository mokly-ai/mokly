//! Agent login metadata, sealed writes, and turn login selection.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::SessionAgent;
use uuid::Uuid;

use crate::error::Result;

/// Owner of a stored agent login.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AgentLoginOwner {
    /// The member who connected a personal login.
    User(UserId),
    /// The workspace that owns a shared login.
    Organization(OrganizationId),
}

impl AgentLoginOwner {
    /// Return the stable owner kind and ID used in storage and authenticated data.
    pub fn subject(self) -> (&'static str, Uuid) {
        match self {
            Self::User(id) => ("user", id.0),
            Self::Organization(id) => ("organization", id.0),
        }
    }
}

/// Credential kind stored with a login.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AgentLoginKind {
    /// A member's subscription.
    Subscription,
    /// A provider API key.
    ApiKey,
    /// An API key for a custom endpoint.
    Endpoint,
}

impl AgentLoginKind {
    /// Return the stable kind used in storage and authenticated data.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Subscription => "subscription",
            Self::ApiKey => "api-key",
            Self::Endpoint => "endpoint",
        }
    }

    /// Read the kind of a stored login.
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "subscription" => Some(Self::Subscription),
            "api-key" => Some(Self::ApiKey),
            "endpoint" => Some(Self::Endpoint),
            _ => None,
        }
    }
}

/// A provider refusal that requires a new credential.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AgentLoginRefusal {
    /// The provider did not authorize the credential.
    Unauthorized,
    /// The provider rejected a request to refresh the credential.
    RefreshRejected,
}

impl AgentLoginRefusal {
    /// Return the stable refusal value used in storage.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unauthorized => "unauthorized",
            Self::RefreshRejected => "refresh-rejected",
        }
    }
}

/// Login metadata for display and turn selection.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AgentLogin {
    /// ID of this credential. Each replacement has its own ID.
    pub id: Uuid,
    /// Credential kind.
    pub kind: AgentLoginKind,
    /// Whether a provider refusal was recorded for this login.
    pub refused: bool,
}

/// Whole credential replacement, sealed for its target login ID.
pub struct AgentLoginWrite {
    /// ID reserved for this write before its transaction begins.
    pub id: Uuid,
    /// Owner selected by the caller's access policy.
    pub owner: AgentLoginOwner,
    /// Agent that uses the credential.
    pub agent: SessionAgent,
    /// Kind of the new credential.
    pub kind: AgentLoginKind,
    /// ID of the key that sealed the credential.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the new credential.
    pub secret: Vec<u8>,
    /// Time of the replacement or connection.
    pub at: DateTime<Utc>,
}

/// One stored login with its sealed credential bytes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredAgentLogin {
    /// Login identity.
    pub id: Uuid,
    /// Owner of the login.
    pub owner: AgentLoginOwner,
    /// Agent that uses the login.
    pub agent: SessionAgent,
    /// Credential kind.
    pub kind: AgentLoginKind,
    /// ID of the key that sealed the credential.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the credential.
    pub secret: Vec<u8>,
}

/// Personal and workspace candidates read in one database snapshot.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct TurnLoginCandidates {
    /// Starter's personal login for the agent.
    pub personal: Option<AgentLogin>,
    /// Login of the workspace in which the turn runs.
    pub workspace: Option<AgentLogin>,
}

/// Login selected for a turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TurnLogin {
    /// The starter's personal login.
    Personal(AgentLogin),
    /// The workspace's shared login.
    Workspace(AgentLogin),
    /// The gateway's own login, charged to Mokly credits.
    MoklyCredits,
}

impl TurnLoginCandidates {
    /// Pick the ready personal login first, then the ready workspace login, then Mokly credits.
    pub fn select(self) -> TurnLogin {
        self.personal
            .filter(|login| !login.refused)
            .map(TurnLogin::Personal)
            .or_else(|| {
                self.workspace
                    .filter(|login| !login.refused)
                    .map(TurnLogin::Workspace)
            })
            .unwrap_or(TurnLogin::MoklyCredits)
    }
}

/// Login queries used inside the caller's transaction.
#[unimock::unimock(api = AgentLoginsMock)]
pub trait AgentLogins {
    /// Read one login and its sealed credential by ID.
    fn agent_login_by_id(&mut self, id: Uuid) -> Result<Option<StoredAgentLogin>>;
    /// Read only the metadata of an owner's login for the agent.
    fn agent_login(
        &mut self,
        owner: AgentLoginOwner,
        agent: SessionAgent,
    ) -> Result<Option<AgentLogin>>;

    /// Replace the owner's login with a new row under the reserved ID.
    ///
    /// Call inside a store transaction so the delete and insert commit together.
    fn save_agent_login(&mut self, write: &AgentLoginWrite) -> Result<()>;

    /// Remove the owner's login for the agent, if any.
    fn delete_agent_login(&mut self, owner: AgentLoginOwner, agent: SessionAgent) -> Result<()>;

    /// Record the first refusal for this login ID. A missing or marked ID is a no-op.
    fn mark_agent_login_refused(
        &mut self,
        id: Uuid,
        refusal: AgentLoginRefusal,
        at: DateTime<Utc>,
    ) -> Result<()>;

    /// Read a turn's two candidates in one statement without reading either secret.
    fn turn_login_candidates(
        &mut self,
        starter: UserId,
        workspace: OrganizationId,
        agent: SessionAgent,
    ) -> Result<TurnLoginCandidates>;
}

#[cfg(test)]
#[path = "_tests_/agent_logins_tests.rs"]
mod tests;
