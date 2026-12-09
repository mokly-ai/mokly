//! One-use credentials for an agent branch's live screens.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, UserId};
use uuid::Uuid;

use crate::error::Result;

/// Stored digest and scope of a grant.
pub struct ScreenGrant {
    /// SHA-256 of the one-use credential, in lowercase hexadecimal.
    pub digest: String,
    /// Exact agent branch that can consume this grant.
    pub branch_id: Uuid,
    /// Reader whose membership is checked at exchange.
    pub user_id: UserId,
    /// Exclusive deadline for consuming the grant.
    pub expires_at: DateTime<Utc>,
}

/// Queries for screen grants and their branch audience.
#[unimock::unimock(api = ScreenGrantsMock)]
pub trait ScreenGrants {
    /// Read the project of the agent branch named by a session host.
    fn screen_branch_project(&mut self, branch: Uuid) -> Result<Option<ProjectId>>;
    /// Store a grant by digest.
    fn insert_screen_grant(&mut self, grant: &ScreenGrant) -> Result<()>;
    /// Delete a matching, unexpired grant and return the reader's ID.
    fn consume_screen_grant(
        &mut self,
        digest: &str,
        branch: Uuid,
        now: DateTime<Utc>,
    ) -> Result<Option<UserId>>;
    /// Delete grants at or past their deadlines.
    fn prune_screen_grants(&mut self, now: DateTime<Utc>) -> Result<()>;
}
