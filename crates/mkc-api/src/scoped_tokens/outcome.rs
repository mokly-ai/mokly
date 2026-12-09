//! The class of a failed user-token call, as a log names it.

use mkc_github_interface::user_tokens::Error;

/// The class of a failed scoped-token or revoke call.
pub(crate) fn outcome_class(error: &Error) -> &'static str {
    match error {
        Error::UserTokenRefused => "user_token_refused",
        Error::RequestRefused { .. } => "request_refused",
        Error::ClientRefused => "client_refused",
        Error::RateLimited { .. } => "rate_limited",
        Error::Unavailable => "unavailable",
        Error::Internal(_) => "internal",
    }
}
