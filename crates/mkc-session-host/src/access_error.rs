//! Outcomes of screen access checks.

use std::result;

use internal_error::InternalError;
use thiserror::Error;

/// Why the session host could not grant access or find a route.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum AccessError {
    /// The credential or the reader's current membership did not grant access.
    #[error("[mkc-session-host/access] screen access refused")]
    Unauthorized,
    /// No agent branch has this ID.
    #[error("[mkc-session-host/access] unknown agent branch")]
    NotFound,
    /// The branch has no online link with a live replica.
    #[error("[mkc-session-host/access] screen route unavailable")]
    Unavailable,
    /// A store or signing-key failure.
    #[error("[mkc-session-host/access] internal: {0:?}")]
    Internal(#[from] InternalError),
}

/// Result of a screen access operation.
pub type Result<T> = result::Result<T, AccessError>;
