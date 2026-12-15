//! Safe failures from credential storage and the OAuth exchange.

use serde::Deserialize;
use thiserror::Error;

/// Result of an OAuth or credential store operation.
pub type Result<T> = std::result::Result<T, Error>;

/// Network operations whose names are safe in diagnostics.
#[derive(Clone, Copy, Debug, Error, Eq, PartialEq)]
pub enum Operation {
    /// Read the receiver's OAuth configuration.
    #[error("OAuth discovery")]
    Discovery,
    /// Exchange an authorization code.
    #[error("Code exchange")]
    Exchange,
    /// Rotate a pair of stored tokens.
    #[error("Login refresh")]
    Refresh,
    /// Revoke the stored login.
    #[error("Login revoke")]
    Revoke,
}

/// Standard OAuth reasons from a token or revocation response.
#[derive(Clone, Copy, Debug, Deserialize, Error, Eq, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Refusal {
    /// The grant no longer works, or does not match this request.
    #[error("invalid_grant")]
    InvalidGrant,
    /// The receiver did not accept the client.
    #[error("invalid_client")]
    InvalidClient,
    /// The form could not be used.
    #[error("invalid_request")]
    InvalidRequest,
    /// The receiver cannot handle this type of grant.
    #[error("unsupported_grant_type")]
    UnsupportedGrantType,
    /// The client cannot use this grant type.
    #[error("unauthorized_client")]
    UnauthorizedClient,
    /// The requested scope was refused.
    #[error("invalid_scope")]
    InvalidScope,
    /// The server asked the client to try later.
    #[error("temporarily_unavailable")]
    TemporarilyUnavailable,
    /// The server cannot complete the request.
    #[error("server_error")]
    ServerError,
    /// The server cannot revoke that type of token.
    #[error("unsupported_token_type")]
    UnsupportedTokenType,
}

/// A failure that can be shown without exposing server responses or credentials.
#[derive(Debug, Error)]
pub enum Error {
    /// The configured receiver does not meet the OAuth transport policy.
    #[error(
        "Use an absolute HTTPS receiver URL without credentials or a fragment. HTTP is allowed for loopback IP addresses and localhost."
    )]
    Endpoint,
    /// An advertised endpoint does not meet the OAuth transport policy.
    #[error("OAuth discovery returned an invalid endpoint URL. Use HTTPS for remote endpoints.")]
    DiscoveryEndpoint,
    /// No fallback file location is available.
    #[error("The user configuration directory could not be found.")]
    ConfigurationDirectory,
    /// The local credential store cannot be read or updated.
    #[error("The local login store could not be read or updated.")]
    Store,
    /// A request could not be sent or read.
    #[error("{0} could not reach the receiver.")]
    Transport(Operation),
    /// The receiver did not send a usable success body.
    #[error("{0} returned an invalid response.")]
    Response(Operation),
    /// The receiver reported an error with an HTTP status.
    #[error("{operation} failed with HTTP {status}.")]
    Http {
        /// Request that was refused.
        operation: Operation,
        /// The receiver's status code.
        status: u16,
    },
    /// The receiver returned a recognized OAuth reason.
    #[error("{operation} failed ({reason}).")]
    Refused {
        /// Request that was refused.
        operation: Operation,
        /// The standardized reason code.
        reason: Refusal,
    },
    /// RFC 8414 issuer validation failed.
    #[error("The OAuth discovery issuer differs from the receiver origin.")]
    Issuer,
    /// The host could not supply secure random values.
    #[error("The system could not create the OAuth proof.")]
    Random,
    /// A matched authorization return carried an OAuth error.
    #[error("Authorization failed ({0}).")]
    Authorization(String),
    /// Loopback broke after the browser was told to use it.
    #[error("The browser callback connection failed.")]
    Loopback,
    /// The terminal could not supply a pasted authorization code.
    #[error("The terminal did not provide a sign-in code.")]
    Input,
    /// The operator ended the sign-in.
    #[error("Sign-in was cancelled.")]
    Cancelled,
}
