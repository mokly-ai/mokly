//! Failures at the link upgrade and screen boundaries.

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
    /// A server or store failure.
    #[error("[mkc-api/connect/link] internal: {0:?}")]
    Internal(#[from] InternalError),
}

/// A screen request could not reach the machine's serve process.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum ScreenError {
    /// No socket for the requested link is held by this replica.
    #[error("[mkc-api/connect/link] socket is not held by this replica")]
    NotHeld,
    /// The link's connection closed.
    #[error("[mkc-api/connect/link] socket closed")]
    Closed,
    /// The link could not complete the HTTP/2 request.
    #[error("[mkc-api/connect/link] screen request failed")]
    Failed,
}
