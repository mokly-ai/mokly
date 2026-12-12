//! Failures at the link upgrade boundary.

use internal_error::InternalError;
use thiserror::Error;

/// The listener could not accept a connect socket upgrade.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum UpgradeError {
    /// The request lacks a valid WebSocket upgrade or bearer credential.
    #[error("[mkc-api/connect/link] invalid upgrade request")]
    InvalidRequest,
    /// The token is unknown, its link was replaced, or its link or sandbox ended.
    #[error("[mkc-api/connect/link] link token refused")]
    TokenRefused,
    /// The replica is shutting down or already holds its maximum number of admitted sockets.
    #[error("[mkc-api/connect/link] replica is shutting down or at its link limit")]
    Unavailable,
    /// A server or store failure.
    #[error("[mkc-api/connect/link] internal: {0:?}")]
    Internal(#[from] InternalError),
}
