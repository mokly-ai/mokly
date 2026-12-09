//! The host origin rule that Serve's `--host-origin` option and the link's exchange answer share.

use std::fmt;
use std::str::FromStr;

use serde::Serialize;
use thiserror::Error;
use url::Url;

/// The serialized origin of the one host page that a serve admits.
///
/// Only [`FromStr`] builds a value, so each value is a valid host origin in its serialized
/// form: the ASCII serialization of the URL origin for `http`, `https`, `ws`, `wss` and
/// `ftp`, and `{scheme}://{host}[:{port}]` with the host in ASCII lower case for any
/// other scheme.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct HostOrigin(String);

/// Why a value is not a valid host origin.
#[derive(Debug, Eq, Error, PartialEq)]
pub enum HostOriginError {
    /// The value is not `{scheme}://{host}[:{port}]` with a host, or it is a `file:` origin.
    #[error(
        "[mokly-model/host_origin] Use an origin with a scheme and host, such as https://host.example."
    )]
    Invalid,
    /// The parsed host is `*` or holds `*`.
    #[error(
        "[mokly-model/host_origin] Use an origin whose host has no *, such as https://host.example."
    )]
    Wildcard,
    /// The parsed host holds `;` or `,`, which end a source list of a framing policy.
    #[error(
        "[mokly-model/host_origin] Use an origin whose host has no semicolon or comma, such as https://host.example."
    )]
    Separator,
}

impl HostOrigin {
    /// Read the serialized origin, such as `https://app.example`.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for HostOrigin {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0)
    }
}

impl FromStr for HostOrigin {
    type Err = HostOriginError;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        stable(serialize(value)?)
    }
}

/// Keep a built form only when a second pass of the rule gives the same form.
fn stable(form: String) -> Result<HostOrigin, HostOriginError> {
    match serialize(&form) {
        Ok(again) if again == form => Ok(HostOrigin(form)),
        // A `Wildcard` or `Separator` result of the second pass becomes `Invalid`.
        _ => Err(HostOriginError::Invalid),
    }
}

/// Check a value against the host origin rule, and build its serialized form.
fn serialize(value: &str) -> Result<String, HostOriginError> {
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
    if host.contains([';', ',']) {
        return Err(HostOriginError::Separator);
    }
    if url.origin().is_tuple() {
        return Ok(url.origin().ascii_serialization());
    }
    let port = url
        .port()
        .map_or_else(String::new, |port| format!(":{port}"));
    Ok(format!(
        "{}://{}{port}",
        url.scheme(),
        host.to_ascii_lowercase()
    ))
}

#[cfg(test)]
#[path = "_tests_/host_origin_tests.rs"]
mod host_origin_tests;
