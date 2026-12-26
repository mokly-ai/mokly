//! Public credential refusals delegated by the API error boundary.

/// Invalid or spent credentials for desktop and email sign-in, and a sign-in
/// that would make a new account while new accounts are closed.
#[derive(Debug, thiserror::Error, rpc_error::RpcError)]
pub enum SignInError {
    /// Request a new sign-in link.
    #[error("[mkc-api-contract/sign_in_error] magic link invalid")]
    #[rpc_error(
        code = "bad-request",
        severity = "warn",
        reason = "magic-link-invalid",
        message = "Request a new sign-in link."
    )]
    MagicLinkInvalid,
    /// Request a new sign-in link.
    #[error("[mkc-api-contract/sign_in_error] magic link expired")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "magic-link-expired",
        message = "Request a new sign-in link."
    )]
    MagicLinkExpired,
    /// Request a new sign-in link.
    #[error("[mkc-api-contract/sign_in_error] magic link used")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "magic-link-used",
        message = "Request a new sign-in link."
    )]
    MagicLinkUsed,
    /// An email, GitHub or Google sign-in would make a new account while new accounts are closed.
    #[error("[mkc-api-contract/sign_in_error] sign-ups closed")]
    #[rpc_error(
        code = "failed-precondition",
        severity = "warn",
        reason = "sign-ups-closed",
        message = "New accounts are closed for now."
    )]
    SignUpsClosed,
}
