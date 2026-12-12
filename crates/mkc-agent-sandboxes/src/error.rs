//! Failures of the sandbox worker.

use std::result;

use internal_error::InternalError;
use thiserror::Error;

/// Failures of the sandbox worker.
///
/// Every failure is internal: the worker logs it, and a later claim or pass tries again.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum Error {
    /// A store, provider, GitHub or runtime failure, with its preserved source.
    #[error("[mkc-agent-sandboxes/error] internal: {0:?}")]
    Internal(#[from] InternalError),
}

/// Result of the sandbox worker.
pub type Result<T> = result::Result<T, Error>;
