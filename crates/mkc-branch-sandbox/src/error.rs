//! Errors that the worker branches on, with no provider text.

use std::result;

use internal_error::InternalError;
use thiserror::Error;

/// Failures of a branch sandbox operation.
///
/// No variant carries provider error text, because such text can hold a
/// credential. An internal failure carries a fixed fact of this crate.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum Error {
    /// The provider no longer has the sandbox: it is not found, destroyed or failed.
    #[error("[mkc-branch-sandbox/error] the sandbox is gone")]
    Gone,
    /// The provider was unavailable or gave no answer in time, so the result
    /// is unknown. The same call can run again.
    #[error("[mkc-branch-sandbox/error] the sandbox provider is unavailable")]
    Unavailable,
    /// The launcher of `mokly connect` reported that connect did not start.
    #[error("[mkc-branch-sandbox/error] mokly connect did not start")]
    ConnectFailed,
    /// An unexpected provider answer or an invalid composition.
    #[error("[mkc-branch-sandbox/error] internal failure")]
    Internal(#[from] InternalError),
}

/// Result of a branch sandbox operation.
pub type Result<T> = result::Result<T, Error>;
