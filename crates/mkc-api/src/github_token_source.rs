//! The source of a fresh access token of a member's kept GitHub grant.
//!
//! Mokly never refreshes a GitHub token itself. GitHub spends a refresh token
//! at its first use, so a second refresh path could race the model gateway,
//! which owns the rotation of each kept grant, and lose the grant. The
//! production source asks the gateway for the token.

use async_trait::async_trait;
use internal_error::InternalError;
use mkc_github_interface::credentials::Secret;
use thiserror::Error;
use uuid::Uuid;

/// Why a source gave no token. The caller reads the grant again to learn
/// whether only a new GitHub sign-in helps.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum GitHubTokenError {
    /// The source failed to give a token of the grant.
    #[error("[mkc-api/github_token_source] internal: {0:?}")]
    Internal(#[from] InternalError),
}

/// Gives a fresh access token of a kept grant, by the grant's ID.
#[unimock::unimock(api = GitHubTokenSourceMock)]
#[async_trait]
pub trait GitHubTokenSource: Send + Sync {
    /// A fresh access token of the kept grant `grant`. The source refreshes
    /// the grant under its rotation right when the token is near its expiry.
    async fn github_token(&self, grant: Uuid) -> Result<Secret, GitHubTokenError>;
}
