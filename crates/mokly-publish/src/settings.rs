//! Validated request credentials and same-origin URL boundaries.

use url::Url;

use crate::error::{Error, Result};
use crate::redaction::{Secret, SecretMatcher};

/// A validated bearer credential, deliberately opaque in diagnostics.
#[derive(Clone, Debug)]
pub struct Token {
    secret: Secret,
}

impl Token {
    /// Require the RFC bearer-token grammar, including trailing padding.
    pub fn new(value: Secret) -> Result<Self> {
        let core = value.expose().trim_end_matches('=');
        if core.is_empty()
            || !core
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || b"._~+/-".contains(&byte))
        {
            return Err(Error::Token);
        }
        Ok(Self { secret: value })
    }

    /// Expose the credential only to an HTTP implementation. Never log this value.
    pub fn expose(&self) -> &str {
        self.secret.expose()
    }

    /// Create the shared matcher used by completion and terminal consumers.
    pub fn matcher(&self) -> SecretMatcher {
        SecretMatcher::new(self.expose().to_owned())
    }
}

/// One fully validated upload configuration.
#[derive(Clone, Debug)]
pub struct Settings {
    /// Configured endpoint or resolved Plan URL, including its path and query.
    pub(crate) endpoint: Url,
    /// Secret credential, never included in logs or error messages.
    pub(crate) token: Token,
    /// Concurrent Blob request bound, inclusive 1 through 32.
    pub(crate) concurrency: u8,
}

impl Settings {
    /// Normalized receiver origin or exact Plan URL, including its path and query.
    pub fn endpoint(&self) -> &Url {
        &self.endpoint
    }
    /// Credential for a caller-owned HTTP adapter.
    pub fn token(&self) -> &Token {
        &self.token
    }
    /// Maximum concurrent Blob requests.
    pub fn concurrency(&self) -> u8 {
        self.concurrency
    }

    /// Validate the resolved explicit options or environment fallbacks.
    pub fn new(endpoint: &str, token: Secret, concurrency: u8) -> Result<Self> {
        let endpoint = parse_endpoint(endpoint)?;
        if !(1..=32).contains(&concurrency) {
            return Err(Error::Concurrency);
        }
        Ok(Self {
            endpoint,
            token: Token::new(token)?,
            concurrency,
        })
    }

    /// Validate a receiver URL against the configured endpoint's origin.
    pub fn receiver_url(&self, value: &str) -> Result<Url> {
        let Ok(url) = Url::parse(value) else {
            return Err(Error::Failed);
        };
        if !request_url(&url) || url.origin() != self.endpoint.origin() {
            return Err(Error::Failed);
        }
        Ok(url)
    }
}

/// Validate an explicit receiver origin or Plan URL without reading credentials.
pub fn parse_endpoint(value: &str) -> Result<Url> {
    match Url::parse(value) {
        Ok(url) if request_url(&url) && url.fragment().is_none() => Ok(url),
        _ => Err(Error::Endpoint),
    }
}

pub(crate) fn request_url(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
        && url.host_str().is_some()
        && url.username().is_empty()
        && url.password().is_none()
}
