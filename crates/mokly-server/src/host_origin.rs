//! The exact HTTP header values of the configured host origin.

use axum::http::HeaderValue;
use axum::http::header::{ACCESS_CONTROL_ALLOW_ORIGIN, CONTENT_SECURITY_POLICY, CONTENT_TYPE};
use axum::response::Response;
use mokly_model::host_origin::HostOrigin;
use thiserror::Error;

use crate::validator::UnchangedMediaType;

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
    ///
    /// A 304 of an HTML file carries the policy too, because a browser keeps each stored
    /// header that the 304 does not replace.
    pub(crate) fn apply(&self, response: &mut Response) {
        let html = is_html(response);
        let headers = response.headers_mut();
        headers.insert(ACCESS_CONTROL_ALLOW_ORIGIN, self.origin.clone());
        if html {
            headers.insert(CONTENT_SECURITY_POLICY, self.ancestors.clone());
        }
    }
}

/// Whether a response, or the stored copy that a 304 answers for, is HTML.
fn is_html(response: &Response) -> bool {
    let media_type = match response.headers().get(CONTENT_TYPE) {
        Some(value) => value.as_bytes(),
        None => match response.extensions().get::<UnchangedMediaType>() {
            Some(UnchangedMediaType(value)) => value.as_bytes(),
            None => return false,
        },
    };
    media_type
        .split(|byte| *byte == b';')
        .next()
        .is_some_and(|mime| mime.trim_ascii().eq_ignore_ascii_case(b"text/html"))
}

#[cfg(test)]
#[path = "_tests_/host_origin_tests.rs"]
mod host_origin_tests;
