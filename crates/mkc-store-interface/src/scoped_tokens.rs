//! The scoped GitHub tokens of agent turns, sealed for their rows.
//!
//! A turn runs while its row has no revocation, no end and a later expiry. A
//! running turn keeps at most one token. A newer token retires the kept one,
//! and each retired token, and each token of a turn that no longer runs, is
//! open until the revoke loop closes it. A closed row holds no sealed token.

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use uuid::Uuid;

use crate::error::Result;

/// The running turn that a turn token's digest names.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RunningTurn {
    /// The turn.
    pub id: Uuid,
    /// The project of the turn's session and agent branch.
    pub project_id: ProjectId,
    /// The starter's GitHub grant that the turn's row names, if any.
    pub github_grant_id: Option<Uuid>,
    /// The token that the turn keeps, if any.
    pub kept: Option<KeptScopedToken>,
}

/// The kept token of a running turn, sealed for its row.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct KeptScopedToken {
    /// The token's row.
    pub id: Uuid,
    /// ID of the key that sealed the token.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the token.
    pub secret: Vec<u8>,
    /// Digest of the user token that made the token.
    pub user_token_digest: String,
    /// GitHub's expiry of the token, if GitHub gave one.
    pub expires_at: Option<DateTime<Utc>>,
}

/// A new token of a turn, sealed for its row before the keep write.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ScopedTokenWrite {
    /// ID reserved for the token's row before the seal.
    pub id: Uuid,
    /// The turn.
    pub turn_id: Uuid,
    /// ID of the key that sealed the token.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the token.
    pub secret: Vec<u8>,
    /// Digest of the user token that made the token.
    pub user_token_digest: String,
    /// GitHub's expiry of the token, if GitHub gave one.
    pub expires_at: Option<DateTime<Utc>>,
    /// The kept token that the caller read before it made this token, if any.
    pub replaces: Option<Uuid>,
    /// Time of the write: the row's creation, and the time at which the turn
    /// must still run.
    pub at: DateTime<Utc>,
}

/// What a keep write did with a new token.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ScopedTokenKeep {
    /// The new token is the turn's kept token; the replaced token, if it was
    /// still kept, is retired.
    Kept,
    /// Another request kept a token first. The new token is retired, and this
    /// is the turn's kept token.
    Preceded(KeptScopedToken),
    /// The turn no longer runs. The new token is retired, so the revoke loop
    /// revokes it.
    TurnEnded,
    /// No turn has the ID. Nothing is written, so the caller revokes the new
    /// token itself.
    NoTurn,
}

/// An open token that the revoke loop claimed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ClaimedScopedToken {
    /// The token's row.
    pub id: Uuid,
    /// The turn of the token.
    pub turn_id: Uuid,
    /// ID of the key that sealed the token.
    pub secret_key_id: String,
    /// Nonce and ciphertext of the token.
    pub secret: Vec<u8>,
    /// GitHub's expiry of the token, if GitHub gave one.
    pub expires_at: Option<DateTime<Utc>>,
    /// Time at which the row was written.
    pub created_at: DateTime<Utc>,
    /// The number of failed revokes so far.
    pub revoke_attempts: i32,
}

/// Why a token's row closed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ScopedTokenClose {
    /// GitHub revoked the token.
    Revoked,
    /// GitHub no longer knew the token.
    Gone,
    /// The token reached GitHub's expiry before a revoke.
    Expired,
    /// The token has no known expiry and cannot be revoked any more.
    Abandoned,
}

/// Queries of the turns' scoped tokens, used inside the caller's transaction.
#[unimock::unimock(api = ScopedTokensMock)]
pub trait ScopedTokens {
    /// Read the turn whose token has `token_digest` and that runs at `at`,
    /// with its kept token.
    fn running_turn(
        &mut self,
        token_digest: &str,
        at: DateTime<Utc>,
    ) -> Result<Option<RunningTurn>>;
    /// Lock the turn's row, then write the new token as kept or retired.
    ///
    /// When no turn has the ID, nothing is written. When the turn no longer
    /// runs at `write.at`, the new token is retired. When the turn keeps a
    /// token other than `write.replaces`, the new token is retired and the
    /// kept one is returned. Otherwise the replaced token is retired and the
    /// new token is kept.
    fn keep_scoped_token(&mut self, write: &ScopedTokenWrite) -> Result<ScopedTokenKeep>;
    /// Retire one open token at `at`; a retired or closed token is unchanged.
    fn retire_scoped_token(&mut self, id: Uuid, at: DateTime<Utc>) -> Result<()>;
    /// Claim up to `limit` open tokens that are due for a revoke at `now`,
    /// and move their next revoke to `claim_until`.
    ///
    /// A token is due when it is retired or its turn does not run at `now`,
    /// and its next revoke is unset or not after `now`. Rows that another
    /// transaction locks are skipped.
    fn claim_scoped_tokens(
        &mut self,
        now: DateTime<Utc>,
        claim_until: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<ClaimedScopedToken>>;
    /// Close an open token at `at` for `reason`, and drop its sealed token.
    fn close_scoped_token(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        reason: ScopedTokenClose,
    ) -> Result<()>;
    /// Set the failed revokes and the next revoke time of an open token.
    fn delay_scoped_token(&mut self, id: Uuid, attempts: i32, due_at: DateTime<Utc>) -> Result<()>;
}
