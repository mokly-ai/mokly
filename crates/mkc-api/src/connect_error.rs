//! Public failure reasons for the connect exchange and link upgrade.

use crate::connect::error::Error;
use crate::connect::link::UpgradeError;
use crate::error::ApiError;

/// Client-safe refusals specific to the connect routes.
#[derive(Debug, thiserror::Error, rpc_error::RpcError)]
pub enum ConnectError {
    /// The code is unknown, used, expired, or belongs to an ended sandbox.
    #[error("[mkc-api/connect_error] code refused")]
    #[rpc_error(
        code = "bad-request",
        reason = "connect-code-invalid",
        severity = "warn",
        message = "Use a new connect code."
    )]
    CodeInvalid,
    /// The API does not accept the requested version of the link protocol.
    #[error("[mkc-api/connect_error] unsupported link version")]
    #[rpc_error(
        code = "failed-precondition",
        reason = "connect-unsupported-version",
        severity = "warn",
        message = "Update Mokly and connect again."
    )]
    UnsupportedVersion,
    /// The token is unknown, or the link it names was replaced or ended.
    #[error("[mkc-api/connect_error] link token refused")]
    #[rpc_error(
        code = "unauthenticated",
        reason = "connect-token-invalid",
        severity = "warn",
        message = "Connect again with a new code."
    )]
    TokenInvalid,
}

impl From<Error> for ApiError {
    fn from(error: Error) -> Self {
        match error {
            Error::InvalidInput => Self::ValidationFailed,
            Error::RateLimited(seconds) => Self::RateLimited(seconds),
            Error::UnsupportedLinkVersion => Self::Connect(ConnectError::UnsupportedVersion),
            Error::CodeRefused => Self::Connect(ConnectError::CodeInvalid),
            Error::ProjectMismatch | Error::BranchMismatch => Self::PermissionDenied,
            Error::Internal(source) => Self::Internal(source),
        }
    }
}

impl From<UpgradeError> for ApiError {
    fn from(error: UpgradeError) -> Self {
        match error {
            UpgradeError::InvalidRequest => Self::ValidationFailed,
            UpgradeError::TokenRefused => Self::Connect(ConnectError::TokenInvalid),
            UpgradeError::Unavailable => Self::Unavailable,
            UpgradeError::Internal(source) => Self::Internal(source),
        }
    }
}
