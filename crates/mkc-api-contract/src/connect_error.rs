//! Public failure reasons for the connect exchange and link upgrade.

/// Client-safe refusals specific to the connect routes.
#[derive(Debug, thiserror::Error, rpc_error::RpcError)]
pub enum ConnectError {
    /// The code is unknown, used, expired, or belongs to an ended sandbox.
    #[error("[mkc-api-contract/connect_error] code refused")]
    #[rpc_error(
        code = "bad-request",
        reason = "connect-code-invalid",
        severity = "warn",
        message = "Use a new connect code."
    )]
    CodeInvalid,
    /// The API does not accept the requested version of the link protocol.
    #[error("[mkc-api-contract/connect_error] unsupported link version")]
    #[rpc_error(
        code = "failed-precondition",
        reason = "connect-unsupported-version",
        severity = "warn",
        message = "Update Mokly and connect again."
    )]
    UnsupportedVersion,
    /// The token is unknown, or the link it names was replaced or ended.
    #[error("[mkc-api-contract/connect_error] link token refused")]
    #[rpc_error(
        code = "unauthenticated",
        reason = "connect-token-invalid",
        severity = "warn",
        message = "Connect again with a new code."
    )]
    TokenInvalid,
}
