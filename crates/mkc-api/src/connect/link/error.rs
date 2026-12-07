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
    /// The replica is shutting down or already holds its maximum number of admitted sockets.
    #[error("[mkc-api/connect/link] replica is shutting down or at its link limit")]
    Unavailable,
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
    /// The store has no routable online link under this ID.
    #[error("[mkc-api/connect/link] link is offline")]
    Offline,
    /// The owning replica has no address or could not answer the request.
    #[error("[mkc-api/connect/link] owning replica is unreachable")]
    Unreachable,
    /// The link's connection closed.
    #[error("[mkc-api/connect/link] socket closed")]
    Closed,
    /// The screen request could not be routed or sent to the machine.
    #[error("[mkc-api/connect/link] screen request failed")]
    Failed,
}
