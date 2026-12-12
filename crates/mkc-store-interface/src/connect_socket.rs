//! Connect link authentication, socket ownership and status queries.

use std::net::SocketAddr;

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

/// The stored owner of an online link whose sandbox runs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LinkRoute {
    /// Replica that owns the socket.
    pub replica_id: Uuid,
    /// Internal address. Older replica rows can have no address.
    pub address: Option<SocketAddr>,
}

/// The online link of an agent branch and its replica's internal address.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SessionScreenRoute {
    /// The link to the branch's current sandbox.
    pub link_id: Uuid,
    /// The internal screen listener of the replica that holds this link.
    pub address: SocketAddr,
}

/// Identifies one version of a link's socket ownership.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SocketClaim {
    /// Link ID assigned at exchange.
    pub link_id: Uuid,
    /// Replica that claimed the socket.
    pub replica_id: Uuid,
    /// Stored change time returned by the claim.
    pub since: DateTime<Utc>,
}

/// Unsaved status values to write together with the socket release.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct FinalSocketStatus {
    /// Latest unsaved Serve state, if any.
    pub serve: Option<ServeState>,
    /// Latest unsaved checkout branch, if any. `Some(None)` clears the branch.
    pub branch: Option<Option<String>>,
}

/// Queries for the socket of a connect link.
#[unimock::unimock(api = ConnectSocketsMock)]
pub trait ConnectSockets {
    /// Look up a link by the SHA-256 of its token.
    fn find_connect_token(&mut self, token_hash: &str) -> Result<Option<TokenLink>>;
    /// Read the lifecycle and ownership of a link by ID.
    fn check_connect_link(&mut self, link_id: Uuid) -> Result<Option<LinkCheck>>;
    /// Find the replica of an online, current link whose sandbox runs.
    fn find_connect_screen_route(&mut self, link_id: Uuid) -> Result<Option<LinkRoute>>;
    /// Find the online link and its address for an unpaused sandbox.
    /// Reject heartbeats at or before the cutoff.
    fn find_session_screen_route(
        &mut self,
        branch: Uuid,
        stale_at_or_before: DateTime<Utc>,
    ) -> Result<Option<SessionScreenRoute>>;
    /// Refresh the replica heartbeat and claim a current, running link.
    /// Return the stored timestamp that identifies the claim.
    fn claim_connect_socket(
        &mut self,
        link_id: Uuid,
        replica_id: Uuid,
        address: SocketAddr,
        now: DateTime<Utc>,
    ) -> Result<Option<DateTime<Utc>>>;
    /// Mark the link offline and save any final status values in the same statement.
    /// Return false if the claim is no longer current.
    fn release_connect_socket(
        &mut self,
        claim: SocketClaim,
        now: DateTime<Utc>,
        status: &FinalSocketStatus,
    ) -> Result<bool>;
    /// Store the serve state. Return false if the claim is no longer current.
    fn record_connect_serve(&mut self, claim: SocketClaim, serve: &ServeState) -> Result<bool>;
    /// Store the checkout branch. Return false if the claim is no longer current.
    fn record_connect_branch(&mut self, claim: SocketClaim, branch: Option<&str>) -> Result<bool>;
    /// Record the first goodbye received on a link, even after the socket releases its claim.
    /// The protocol makes goodbye final for the link.
    fn record_connect_goodbye(&mut self, link_id: Uuid, now: DateTime<Utc>) -> Result<()>;
}
