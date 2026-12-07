//! The configured host origin and its exact HTTP header values.

use std::str::FromStr;

use axum::http::header::{ACCESS_CONTROL_ALLOW_ORIGIN, CONTENT_SECURITY_POLICY, CONTENT_TYPE};
use axum::http::{HeaderMap, HeaderValue};
use thiserror::Error;
use url::Url;

/// The origin of the one external host that can read and frame this catalogue.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HostOrigin {
    origin: HeaderValue,
    ancestors: HeaderValue,
}

/// Serve requires a serialized origin with a scheme and host.
#[derive(Debug, Error)]
pub enum HostOriginError {
    /// The supplied value cannot name a host page origin.
    #[error(
        "[mokly-server/host_origin] Use an origin with a scheme and host, such as https://host.example."
    )]
    Invalid,
    /// The supplied host contains a wildcard character.
    #[error(
        "[mokly-server/host_origin] Use an origin whose host has no *, such as https://host.example."
    )]
    Wildcard,
}

impl FromStr for HostOrigin {
    type Err = HostOriginError;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        let Some((scheme, authority)) = value.split_once("://") else {
            return Err(HostOriginError::Invalid);
        };
        if authority.ends_with(':')
            || authority.contains(['/', '\\', '?', '#', '@'])
            || value
                .chars()
                .any(|character| character.is_whitespace() || character.is_control())
            || scheme.eq_ignore_ascii_case("file")
        {
            return Err(HostOriginError::Invalid);
        }
        let Ok(url) = Url::parse(value) else {
            return Err(HostOriginError::Invalid);
        };
        let Some(host) = url.host_str().filter(|host| !host.is_empty()) else {
            return Err(HostOriginError::Invalid);
        };
        if host.contains('*') {
            return Err(HostOriginError::Wildcard);
        }
        let origin = if url.origin().is_tuple() {
            url.origin().ascii_serialization()
        } else {
            let port = url
                .port()
                .map_or_else(String::new, |port| format!(":{port}"));
            format!("{}://{}{port}", url.scheme(), host.to_ascii_lowercase())
        };
        let ancestors_text = format!("frame-ancestors 'self' {origin}");
        let Ok(origin) = HeaderValue::from_bytes(origin.as_bytes()) else {
            return Err(HostOriginError::Invalid);
        };
        let Ok(ancestors) = HeaderValue::from_str(&ancestors_text) else {
            return Err(HostOriginError::Invalid);
        };
        Ok(Self { origin, ancestors })
    }
}

impl HostOrigin {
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
