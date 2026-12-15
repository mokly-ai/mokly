//! The exchange origin to which a machine can send its connect code.

use std::cell::Cell;

use thiserror::Error;
use url::{Host, SyntaxViolation, Url};

/// A Connect exchange URL that follows the machine's transport rules.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ExchangeEndpoint(Url);

impl ExchangeEndpoint {
    /// Parse an HTTPS endpoint or an HTTP endpoint on a loopback host.
    pub fn new(value: &str) -> Result<Self, EndpointError> {
        let violation = Cell::new(None);
        let check_syntax = |code| match code {
            SyntaxViolation::EmbeddedCredentials => violation.set(Some(EndpointError::UserInfo)),
            SyntaxViolation::ExpectedDoubleSlash => violation.set(Some(EndpointError::InvalidUrl)),
            _ => {}
        };
        let parsed = Url::options()
            .syntax_violation_callback(Some(&check_syntax))
            .parse(value);
        let Ok(url) = parsed else {
            return Err(EndpointError::InvalidUrl);
        };
        let Some(host) = url.host() else {
            return Err(EndpointError::InvalidUrl);
        };
        if let Some(error) = violation.into_inner() {
            return Err(error);
        }
        if url.fragment().is_some() {
            return Err(EndpointError::Fragment);
        }
        match url.scheme() {
            "https" => Ok(Self(url)),
            "http" if is_loopback(host) => Ok(Self(url)),
            "http" => Err(EndpointError::RemotePlaintext),
            _ => Err(EndpointError::Scheme),
        }
    }

    /// Read the complete URL for the exchange request.
    pub fn as_url(&self) -> &Url {
        &self.0
    }
}

/// Why a machine cannot use an exchange endpoint.
#[derive(Debug, Eq, Error, PartialEq)]
pub enum EndpointError {
    /// The endpoint is not an absolute URL with a host.
    #[error("[mokly-link/exchange] invalid endpoint URL")]
    InvalidUrl,
    /// The endpoint uses a scheme other than HTTPS or HTTP.
    #[error("[mokly-link/exchange] incorrect endpoint scheme")]
    Scheme,
    /// The endpoint includes user information.
    #[error("[mokly-link/exchange] endpoint contains user information")]
    UserInfo,
    /// The endpoint includes a fragment.
    #[error("[mokly-link/exchange] endpoint contains a fragment")]
    Fragment,
    /// The HTTP endpoint uses a host outside loopback.
    #[error("[mokly-link/exchange] HTTP endpoint requires a loopback host")]
    RemotePlaintext,
}

pub(super) fn is_loopback(host: Host<&str>) -> bool {
    match host {
        Host::Domain(name) => name == "localhost",
        Host::Ipv4(ip) => ip.is_loopback(),
        Host::Ipv6(ip) => ip.is_loopback(),
    }
}
