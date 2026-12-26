//! Google sign-in reasons delegated by the single API error boundary.

use thiserror::Error;

use crate::error::ApiError;

/// Google-specific client-safe reasons.
#[derive(Debug, Error, rpc_error::RpcError)]
pub enum GoogleError {
    /// Start Google sign-in again.
    #[error("[mkc-api-contract/google_error] google-auth-invalid")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "google-auth-invalid",
        message = "Start Google sign-in again."
    )]
    AuthInvalid,
    /// Verify your email address with Google or sign in by email.
    #[error("[mkc-api-contract/google_error] google-email-unverified")]
    #[rpc_error(
        code = "permission-denied",
        severity = "warn",
        reason = "google-email-unverified",
        message = "Verify your email address with Google or sign in by email."
    )]
    EmailUnverified,
    /// Use the Google account linked to your email.
    #[error("[mkc-api-contract/google_error] google-identity-conflict")]
    #[rpc_error(
        code = "already-exists",
        severity = "warn",
        reason = "google-identity-conflict",
        message = "Use the Google account linked to your email."
    )]
    IdentityConflict,
}

impl ApiError {
    /// Start Google sign-in again.
    pub const GOOGLE_AUTH_INVALID: Self = Self::Google(GoogleError::AuthInvalid);
    /// Verify your email address with Google or sign in by email.
    pub const GOOGLE_EMAIL_UNVERIFIED: Self = Self::Google(GoogleError::EmailUnverified);
    /// Use the Google account linked to your email.
    pub const GOOGLE_IDENTITY_CONFLICT: Self = Self::Google(GoogleError::IdentityConflict);
}
