//! Connect policy refusals and internal failures.

use std::result;

use internal_error::InternalError;
use mkc_store_interface::error;
use mkc_store_interface::store::TransactionError;
use thiserror::Error;

/// Code creation and exchange outcomes.
#[derive(Debug, Error, internal_error::ErrorContract)]
pub enum Error {
    /// The request does not match the exchange body grammar.
    #[error("[mkc-api/connect/error] invalid exchange body")]
    InvalidInput,
    /// The peer's window is full. The value is seconds until the next admission.
    #[error("[mkc-api/connect/error] rate limited for {0} seconds")]
    RateLimited(i64),
    /// The body names a link protocol version that this service cannot use.
    #[error("[mkc-api/connect/error] unsupported link version")]
    UnsupportedLinkVersion,
    /// The code is absent, expired or used, or its sandbox record is missing, ended or bound to
    /// another project or branch.
    #[error("[mkc-api/connect/error] connect code refused")]
    CodeRefused,
    /// The checkout repository or config path differs from the project's identity.
    #[error("[mkc-api/connect/error] project mismatch")]
    ProjectMismatch,
    /// The checkout does not report the sandbox's branch.
    #[error("[mkc-api/connect/error] branch mismatch")]
    BranchMismatch,
    /// A query or dependency failure kept for server diagnostics.
    #[error("[mkc-api/connect/error] internal: {0:?}")]
    Internal(#[from] InternalError),
}

impl TransactionError for Error {
    fn into_refusal(self) -> error::Result<Self> {
        match self {
            Self::Internal(source) => Err(error::Error::Internal(source)),
            refusal => Ok(refusal),
        }
    }
}

/// Result of code creation or exchange.
pub type Result<T> = result::Result<T, Error>;
