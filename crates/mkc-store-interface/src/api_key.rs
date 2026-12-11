//! API key records and transactions shared by authentication and key management.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, TokenId, UserId};

use crate::error::Result;
use crate::scopes::ScopeSet;

/// The sole owner of an API key.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeyOwner {
    /// A key that acts as this user.
    Personal(UserId),
    /// A key that acts for this project.
    Project(ProjectId),
}

/// Persisted API key. The plaintext secret is never retained.
#[derive(Clone, Debug)]
pub struct ApiKey {
    /// Opaque identity.
    pub id: TokenId,
    /// User or project that owns the key.
    pub owner: KeyOwner,
    /// User-supplied label.
    pub name: String,
    /// Public part of the key.
    pub prefix: String,
    /// SHA-256 digest of the complete secret.
    pub token_hash: String,
    /// Granted capabilities.
    pub scopes: ScopeSet,
    /// Optional list of projects for a personal key.
    pub project_ids: Option<Vec<ProjectId>>,
    /// Exclusive deadline.
    pub expires_at: Option<DateTime<Utc>>,
    /// Creation time.
    pub created_at: DateTime<Utc>,
    /// Latest recorded use.
    pub last_used_at: Option<DateTime<Utc>>,
    /// Revocation time, if revoked.
    pub revoked_at: Option<DateTime<Utc>>,
}

impl ApiKey {
    /// Whether the key is current at this time.
    pub fn active_at(&self, at: DateTime<Utc>) -> bool {
        self.revoked_at.is_none() && self.expires_at.is_none_or(|end| at < end)
    }
}

/// Queries for API keys within the caller's transaction.
#[unimock::unimock(api = ApiKeysMock)]
pub trait ApiKeys {
    /// Resolve the digest of a bearer.
    fn api_key_by_hash(&mut self, digest: &str) -> Result<Option<ApiKey>>;
    /// Read the key by its opaque identity.
    fn api_key(&mut self, id: TokenId) -> Result<Option<ApiKey>>;
    /// Insert a new key.
    fn insert_api_key(&mut self, value: &ApiKey) -> Result<()>;
    /// Set revocation time once on a key belonging to this owner.
    fn revoke_api_key(&mut self, owner: KeyOwner, id: TokenId, at: DateTime<Utc>) -> Result<bool>;
    /// Set last use if it is absent or older than the given cutoff.
    fn touch_api_key(
        &mut self,
        id: TokenId,
        at: DateTime<Utc>,
        before: DateTime<Utc>,
    ) -> Result<()>;
    /// List the owner's keys by ID.
    fn api_keys(&mut self, owner: KeyOwner) -> Result<Vec<ApiKey>>;
}
