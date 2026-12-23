//! Client-facing refusals that use feedback wording.

use thiserror::Error;

#[derive(Debug, Error, rpc_error::RpcError)]
pub(crate) enum FeedbackError {
    #[error("[mkc-api-contract/feedback_error] rate limited")]
    #[rpc_error(
        code = "resource-exhausted",
        reason = "rate-limited",
        severity = "warn",
        message = "Wait before sending more feedback."
    )]
    RateLimited,
    #[error("[mkc-api-contract/feedback_error] too large")]
    #[rpc_error(
        code = "payload-too-large",
        reason = "payload-too-large",
        severity = "warn",
        message = "Attach files of 7 MB or less in total."
    )]
    TooLarge,
}
