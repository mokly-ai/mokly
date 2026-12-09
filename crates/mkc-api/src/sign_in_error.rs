//! Public credential refusals delegated by the API error boundary.

/// Invalid or spent credentials for desktop and email sign-in.
#[derive(Debug, thiserror::Error, rpc_error::RpcError)]
pub enum SignInError {
    /// Start desktop sign-in again.
    #[error("[mkc-api/sign_in_error] desktop grant invalid")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "desktop-grant-invalid",
        message = "Start desktop sign-in again."
    )]
    DesktopGrantInvalid,
    /// Request a new sign-in link.
    #[error("[mkc-api/sign_in_error] magic link invalid")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "magic-link-invalid",
        message = "Request a new sign-in link."
    )]
    MagicLinkInvalid,
    /// Request a new sign-in link.
    #[error("[mkc-api/sign_in_error] magic link expired")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "magic-link-expired",
        message = "Request a new sign-in link."
    )]
    MagicLinkExpired,
    /// Request a new sign-in link.
    #[error("[mkc-api/sign_in_error] magic link used")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "magic-link-used",
        message = "Request a new sign-in link."
    )]
    MagicLinkUsed,
}
