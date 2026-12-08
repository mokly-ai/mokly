//! Members' kept GitHub grants: sealed user tokens, refusal marks and leases.
//!
//! A grant is a member's GitHub App user token with its refresh token and the
//! token's expiry, sealed for its row. A member keeps at most one grant, and
//! each new grant replaces the older one under a new ID. The rotation lease
//! lets one holder at a time refresh a grant across every API replica.

use chrono::{DateTime, Utc};
use mkc_domain::ids::UserId;
use uuid::Uuid;

use crate::error::Result;

/// A new grant, sealed for its row, that replaces the member's older grant.
pub struct GitHubTokenWrite {
    /// ID reserved for this grant before its transaction begins.
    pub id: Uuid,
    /// The member who granted the tokens.
    pub user_id: UserId,
    /// The member's linked GitHub account.
    pub github_user_id: i64,
    /// ID of the key that sealed the tokens.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the tokens.
    pub secret: Vec<u8>,
    /// Time at which GitHub gave the tokens.
    pub at: DateTime<Utc>,
}

/// Rotated tokens of a grant, sealed for its row and written under its lease.
pub struct GitHubTokenRotation {
    /// The grant.
    pub id: Uuid,
    /// ID of the key that sealed the new tokens.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the new tokens.
    pub secret: Vec<u8>,
    /// Time of the save, which becomes the time of the newest tokens.
    pub at: DateTime<Utc>,
}

/// One stored grant with its sealed tokens, its mark and its lease holder.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredGitHubToken {
    /// Grant identity, which the gateway names as a GitHub login.
    pub id: Uuid,
    /// The member who granted the tokens.
    pub user_id: UserId,
    /// The member's linked GitHub account.
    pub github_user_id: i64,
    /// ID of the key that sealed the tokens.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the tokens.
    pub secret: Vec<u8>,
    /// Whether GitHub refused to refresh the grant.
    pub refused: bool,
    /// Holder of the rotation lease, whether or not its end has passed.
    pub lease_holder: Option<Uuid>,
}

/// Grant queries used inside the caller's transaction.
#[unimock::unimock(api = GitHubTokensMock)]
pub trait GitHubTokens {
    /// Replace the member's grant with a new row under the reserved ID.
    ///
    /// Call inside a store transaction so the delete and insert commit together.
    fn save_github_token(&mut self, write: &GitHubTokenWrite) -> Result<()>;
    /// Read one grant without waiting for a lease or a row lock.
    fn github_token(&mut self, id: Uuid) -> Result<Option<StoredGitHubToken>>;
    /// Lock one grant's row for the rest of the transaction, then read it.
    fn lock_github_token(&mut self, id: Uuid) -> Result<Option<StoredGitHubToken>>;
    /// Read the ID of the member's grant when it has no refusal mark.
    fn usable_github_token(&mut self, user: UserId) -> Result<Option<Uuid>>;
    /// List the unmarked grants whose newest tokens were saved before `saved_before`.
    fn renewable_github_tokens(&mut self, saved_before: DateTime<Utc>) -> Result<Vec<Uuid>>;
    /// Give the lease of an unmarked grant to `holder` until `until`, when no
    /// lease holds it at `now`. Return whether `holder` took it.
    fn take_github_token_lease(
        &mut self,
        id: Uuid,
        holder: Uuid,
        now: DateTime<Utc>,
        until: DateTime<Utc>,
    ) -> Result<bool>;
    /// Clear the lease of a grant only where `holder` still holds it.
    fn release_github_token_lease(&mut self, id: Uuid, holder: Uuid) -> Result<()>;
    /// Write rotated tokens and their time; return whether the grant exists.
    ///
    /// Call after [`Self::lock_github_token`] in the same transaction, once
    /// the caller has checked the lease holder and the refusal mark.
    fn rotate_github_token(&mut self, rotation: &GitHubTokenRotation) -> Result<bool>;
    /// Record the first refusal of a grant. A missing or marked grant is a no-op.
    fn mark_github_token_refused(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<()>;
}
