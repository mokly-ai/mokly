//! The App's calls on a member's user token: a token scoped to one
//! repository, and the revoke of a token.
//!
//! Both calls authenticate as the App with its client ID and client secret.
//! A scoped token has the permissions `contents: write`,
//! `pull_requests: write` and `metadata: read`, and no others.

use std::result;

use chrono::{DateTime, Utc};
use internal_error::InternalError;
use serde::Deserialize;
use thiserror::Error;

use crate::credentials::Secret;

/// Why GitHub gave no scoped token, or did not revoke a token.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum Error {
    /// GitHub refused the user token of a scoped-token call; it answers 404
    /// for an invalid token.
    #[error("[mkc-github-interface/user_tokens] user token refused")]
    UserTokenRefused,
    /// GitHub refused the request: 403, or 422 for a failed validation or a
    /// spammed endpoint.
    #[error("[mkc-github-interface/user_tokens] request refused with HTTP {status}")]
    RequestRefused {
        /// The HTTP status of the refusal.
        status: u16,
    },
    /// GitHub refused the App's client ID and client secret (401).
    #[error("[mkc-github-interface/user_tokens] client credentials refused")]
    ClientRefused,
    /// GitHub rate limited the App; retry after at least this delay.
    #[error("[mkc-github-interface/user_tokens] rate limited for {retry_after} seconds")]
    RateLimited {
        /// Positive seconds before a retry.
        retry_after: u64,
    },
    /// GitHub is unavailable for now.
    #[error("[mkc-github-interface/user_tokens] unavailable")]
    Unavailable,
    /// Unhandled provider, transport or decoding failure.
    #[error("[mkc-github-interface/user_tokens] internal: {0:?}")]
    Internal(#[from] InternalError),
}

/// Result of the user-token calls.
pub type Result<T> = result::Result<T, Error>;

/// The account and the one repository that a scoped token covers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TokenScope {
    /// GitHub ID of the user or organization account that owns the repository's
    /// installation.
    pub target_id: i64,
    /// GitHub ID of the repository.
    pub repository_id: i64,
}

/// A token that GitHub scoped to one repository. Its debug output redacts the
/// token.
#[derive(Clone, Debug, Deserialize)]
pub struct ScopedToken {
    /// The scoped token.
    pub token: Secret,
    /// GitHub's expiry of the token; `None` when GitHub gives none.
    pub expires_at: Option<DateTime<Utc>>,
}

/// How a revoke ended a token.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Revocation {
    /// GitHub revoked the token (204).
    Revoked,
    /// GitHub no longer knew the token (404), so it had already ended.
    Gone,
}

/// The App's calls on a member's user token, with the App's client ID and
/// client secret.
#[unimock::unimock(api = UserTokensMock)]
pub trait UserTokens: Send + Sync {
    /// Make a token from `user_token` for the account and the one repository
    /// of `scope`, with the three fixed permissions.
    fn scoped(&self, user_token: &Secret, scope: TokenScope) -> Result<ScopedToken>;
    /// Revoke `token`; a token that GitHub no longer knows is
    /// [`Revocation::Gone`].
    fn revoke(&self, token: &Secret) -> Result<Revocation>;
}
