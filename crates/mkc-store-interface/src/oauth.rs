//! Login, code and token records for the OAuth authorization server.

use chrono::{DateTime, Utc};
use mkc_domain::ids::UserId;
use uuid::Uuid;

use crate::auth_prune::PruneBatch;
use crate::error::Result;
use crate::scopes::ScopeSet;

/// One approved login, including the exclusive deadlines for its credentials.
#[derive(Clone, Debug)]
pub struct OAuthLogin {
    /// ID used in the user's Signed-in apps list.
    pub id: Uuid,
    /// User who approved the request.
    pub user_id: UserId,
    /// Registered public client ID.
    pub client_id: String,
    /// Scopes approved by the user.
    pub scopes: ScopeSet,
    /// Optional display label supplied by the client.
    pub device_label: Option<String>,
    /// Time the user approved the request.
    pub created_at: DateTime<Utc>,
    /// Most recent code exchange or refresh.
    pub last_used_at: Option<DateTime<Utc>>,
    /// End of the approval code or the newest refresh token.
    pub idle_expires_at: DateTime<Utc>,
    /// Absolute end of the login.
    pub expires_at: DateTime<Utc>,
    /// Time the login was revoked, if any.
    pub revoked_at: Option<DateTime<Utc>>,
}

impl OAuthLogin {
    /// Whether the login still admits a credential.
    pub fn active_at(&self, now: DateTime<Utc>) -> bool {
        self.revoked_at.is_none() && now < self.expires_at && now < self.idle_expires_at
    }
}

/// One-use credential bound to the login and the original authorization request.
#[derive(Clone, Debug)]
pub struct OAuthCode {
    /// SHA-256 digest of the code.
    pub code_hash: String,
    /// Login that owns the approved user, client and scopes.
    pub login_id: Uuid,
    /// Exact redirect URI supplied or selected at approval.
    pub redirect_uri: String,
    /// S256 challenge for the exchange.
    pub challenge: String,
    /// Exclusive code deadline.
    pub expires_at: DateTime<Utc>,
    /// Exchange time, retained to refuse subsequent exchanges.
    pub used_at: Option<DateTime<Utc>>,
}

/// One token pair. Prior digests stay available for revocation and reuse detection.
#[derive(Clone, Debug)]
pub struct OAuthTokenPair {
    /// SHA-256 digest of the access token.
    pub access_hash: String,
    /// SHA-256 digest of the refresh token.
    pub refresh_hash: String,
    /// Login that issued this pair.
    pub login_id: Uuid,
    /// Exclusive access-token deadline.
    pub access_expires_at: DateTime<Utc>,
    /// Time when the refresh token was used to issue a successor.
    pub refreshed_at: Option<DateTime<Utc>>,
}

impl OAuthTokenPair {
    /// Whether the access token is within its exclusive lifetime.
    pub fn access_active_at(&self, now: DateTime<Utc>) -> bool {
        now < self.access_expires_at
    }
}

/// Token kind selects the digest column for a lookup.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OAuthTokenKind {
    /// Access token.
    Access,
    /// Refresh token.
    Refresh,
}

/// Queries used in the OAuth server's transaction boundaries.
#[unimock::unimock(api = OAuthLoginsMock)]
pub trait OAuthLogins {
    /// Insert the login before saving its authorization code.
    fn insert_oauth_login(&mut self, login: &OAuthLogin) -> Result<()>;
    /// Insert a code for an approved login.
    fn insert_oauth_code(&mut self, code: &OAuthCode) -> Result<()>;
    /// Look up a code by its digest.
    fn oauth_code(&mut self, digest: &str) -> Result<Option<OAuthCode>>;
    /// Consume an unused, unexpired code.
    fn consume_oauth_code(&mut self, digest: &str, now: DateTime<Utc>) -> Result<bool>;
    /// Read the login for access-token authentication.
    fn oauth_login(&mut self, id: Uuid) -> Result<Option<OAuthLogin>>;
    /// Lock the login before a write that depends on its current state.
    fn lock_oauth_login(&mut self, id: Uuid) -> Result<Option<OAuthLogin>>;
    /// Look up a token pair by one of its digests.
    fn oauth_token_pair(
        &mut self,
        kind: OAuthTokenKind,
        digest: &str,
    ) -> Result<Option<OAuthTokenPair>>;
    /// Save the new pair within the code exchange or refresh transaction.
    fn insert_oauth_token_pair(&mut self, pair: &OAuthTokenPair) -> Result<()>;
    /// Mark a refresh credential as used once.
    fn consume_oauth_refresh(&mut self, digest: &str, now: DateTime<Utc>) -> Result<bool>;
    /// Record successful exchange or refresh and the next idle deadline.
    fn touch_oauth_login(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        idle_expires_at: DateTime<Utc>,
    ) -> Result<()>;
    /// Revoke a login for its user. Return false if no owned login exists.
    fn revoke_oauth_login(&mut self, user: UserId, id: Uuid, at: DateTime<Utc>) -> Result<bool>;
    /// List a user's active logins by most recent use, then approval and ID, newest first.
    fn oauth_logins(&mut self, user: UserId, now: DateTime<Utc>) -> Result<Vec<OAuthLogin>>;
    /// Remove one batch of codes past the retention cutoff.
    fn prune_oauth_codes(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize>;
    /// Remove one batch of logins past the retention cutoff.
    fn prune_oauth_logins(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize>;
}
