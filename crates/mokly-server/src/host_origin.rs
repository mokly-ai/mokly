//! The exact HTTP header values of the configured host origin.

use axum::http::header::{ACCESS_CONTROL_ALLOW_ORIGIN, CONTENT_SECURITY_POLICY, CONTENT_TYPE};
use axum::http::{HeaderMap, HeaderValue};
use mokly_model::host_origin::HostOrigin;
use thiserror::Error;

/// The headers that let the one external host page read and frame this catalogue.
///
/// Serve builds them once from a [`HostOrigin`], when it is configured, so every response
/// names the serialized origin of the host.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HostHeaders {
    origin: HeaderValue,
    ancestors: HeaderValue,
}

/// Serve cannot write the host origin into its response headers.
#[derive(Debug, Error)]
pub enum HostHeadersError {
    /// The serialized origin is not a valid HTTP header value.
    #[error("[mokly-server/host_origin] The host origin cannot be an HTTP header value.")]
    HeaderValue,
}

impl HostHeaders {
    /// Build `Access-Control-Allow-Origin` and `frame-ancestors 'self' {origin}` for a host origin.
    pub fn new(host_origin: &HostOrigin) -> Result<Self, HostHeadersError> {
        let Ok(origin) = HeaderValue::from_str(host_origin.as_str()) else {
            return Err(HostHeadersError::HeaderValue);
        };
        let Ok(ancestors) = HeaderValue::from_str(&format!("frame-ancestors 'self' {host_origin}"))
        else {
            return Err(HostHeadersError::HeaderValue);
        };
        Ok(Self { origin, ancestors })
    }

    /// Compare the request header with the serialized host origin.
    pub(crate) fn matches(&self, origin: &HeaderValue) -> bool {
        self.origin == *origin
    }

    /// Admit the host on every response and set its framing policy on HTML.
    pub(crate) fn apply(&self, headers: &mut HeaderMap) {
        headers.insert(ACCESS_CONTROL_ALLOW_ORIGIN, self.origin.clone());
        if headers.get(CONTENT_TYPE).is_some_and(|value| {
            value
                .as_bytes()
                .split(|byte| *byte == b';')
                .next()
                .is_some_and(|mime| mime.trim_ascii().eq_ignore_ascii_case(b"text/html"))
        }) {
            headers.insert(CONTENT_SECURITY_POLICY, self.ancestors.clone());
        }
    }
}

#[cfg(test)]
#[path = "_tests_/host_origin_tests.rs"]
mod host_origin_tests;
