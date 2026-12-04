//! Connect link authentication, socket ownership and status queries.

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use uuid::Uuid;

use crate::connect_link::ServeState;
use crate::error::Result;

/// Link identity and lifecycle state for an upgrade token.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TokenLink {
    /// Link ID assigned at exchange.
    pub link_id: Uuid,
    /// Sandbox that owns the link.
    pub sandbox_id: Uuid,
    /// Project that owns the sandbox.
    pub project_id: ProjectId,
    /// Branch bound to the sandbox.
    pub branch: String,
    /// Whether a newer exchange replaced the link.
    pub replaced: bool,
    /// Whether the link or its sandbox has ended.
    pub ended: bool,
}

/// Persisted socket ownership and lifecycle state for a held link.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LinkCheck {
    /// Replica that currently owns the socket, if online.
    pub replica_id: Option<Uuid>,
    /// Stored timestamp of the last online or offline change.
    pub online_changed_at: DateTime<Utc>,
    /// Whether a newer exchange replaced the link.
    pub replaced: bool,
    /// Whether the link or its sandbox has ended.
    pub ended: bool,
}

/// Queries for the socket of a connect link.
#[unimock::unimock(api = ConnectSocketsMock)]
pub trait ConnectSockets {
    /// Look up a link by the SHA-256 of its token.
    fn find_connect_token(&mut self, token_hash: &str) -> Result<Option<TokenLink>>;
    /// Read the lifecycle and ownership of a link by ID.
    fn check_connect_link(&mut self, link_id: Uuid) -> Result<Option<LinkCheck>>;
    /// Refresh the replica heartbeat and claim a current, running link.
    /// Return the stored timestamp that identifies the claim.
    fn claim_connect_socket(
        &mut self,
        link_id: Uuid,
        replica_id: Uuid,
        now: DateTime<Utc>,
    ) -> Result<Option<DateTime<Utc>>>;
    /// Mark a link offline only if the replica and claim still match.
    fn release_connect_socket(
        &mut self,
        link_id: Uuid,
        replica_id: Uuid,
        since: DateTime<Utc>,
        now: DateTime<Utc>,
    ) -> Result<bool>;
    /// Store the latest serve state received on a link.
    fn record_connect_serve(&mut self, link_id: Uuid, serve: &ServeState) -> Result<()>;
    /// Store the latest checkout branch received on a link.
    fn record_connect_branch(&mut self, link_id: Uuid, branch: Option<&str>) -> Result<()>;
    /// Record the first goodbye received on a link.
    fn record_connect_goodbye(&mut self, link_id: Uuid, now: DateTime<Utc>) -> Result<()>;
}
