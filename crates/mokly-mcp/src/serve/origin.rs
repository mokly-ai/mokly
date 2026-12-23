//! The serve origin that `MOKLY_SERVE_ORIGIN` names.

use std::ffi::OsStr;
use std::fmt;

use mokly_model::{namespace, routes};
use thiserror::Error;
use url::Url;

/// The absolute `http:` origin of a running serve, such as
/// `http://127.0.0.1:4173`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ServeOrigin(Url);

/// Why `MOKLY_SERVE_ORIGIN` names no origin that the server can read.
#[derive(Clone, Copy, Debug, Error, PartialEq, Eq)]
pub enum OriginError {
    /// The variable is not set, or its value is empty.
    #[error("[mokly-mcp/serve] MOKLY_SERVE_ORIGIN is not set")]
    Missing,
    /// The value is not an absolute `http:` origin.
    #[error("[mokly-mcp/serve] MOKLY_SERVE_ORIGIN is not an http: origin")]
    Invalid,
}

impl OriginError {
    /// The text of the tool error that each call gives.
    pub fn message(self) -> &'static str {
        match self {
            Self::Missing => {
                "MOKLY_SERVE_ORIGIN is not set, so the server cannot reach serve. mokly connect sets it. Or set it to the address of a running mokly serve, such as http://127.0.0.1:4173."
            }
            Self::Invalid => {
                "MOKLY_SERVE_ORIGIN must be an http: origin, such as http://127.0.0.1:4173."
            }
        }
    }
}

impl ServeOrigin {
    /// Read the value of `MOKLY_SERVE_ORIGIN`, or `None` when it is not set.
    /// The value is an absolute `http:` URL with a host, without user
    /// information, a query or a fragment, and with an empty or `/` path.
    pub fn from_setting(value: Option<&OsStr>) -> Result<Self, OriginError> {
        let value = match value {
            None => return Err(OriginError::Missing),
            Some(value) if value.is_empty() => return Err(OriginError::Missing),
            Some(value) => value.to_str().ok_or(OriginError::Invalid)?,
        };
        let Ok(url) = Url::parse(value) else {
            return Err(OriginError::Invalid);
        };
        let origin = url.scheme() == "http"
            && url.host().is_some()
            && url.username().is_empty()
            && url.password().is_none()
            && url.path() == "/"
            && url.query().is_none()
            && url.fragment().is_none();
        if origin {
            Ok(Self(url))
        } else {
            Err(OriginError::Invalid)
        }
    }

    /// The address of the catalogue index of serve.
    pub(crate) fn index(&self) -> Url {
        self.at(&namespace::viewer("index.json"))
    }

    /// The address of the build state of serve.
    pub(crate) fn build_state(&self) -> Url {
        self.at(&namespace::viewer("build.json"))
    }

    /// The address of the detail file of the family whose parent is `family`.
    pub(crate) fn detail(&self, family: &str) -> Url {
        self.at(&routes::encode(&namespace::viewer(&format!(
            "entries/{family}.json"
        ))))
    }

    /// The address of one generated document route of serve.
    pub(crate) fn document(&self, route: &str) -> Url {
        self.at(&routes::encode(&namespace::generated(route)))
    }

    /// The address of an encoded path under the origin.
    fn at(&self, path: &str) -> Url {
        let mut url = self.0.clone();
        url.set_path(&format!("/{path}"));
        url
    }
}

impl fmt::Display for ServeOrigin {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.0.origin().ascii_serialization())
    }
}

#[cfg(test)]
#[path = "_tests_/origin_tests.rs"]
mod origin_tests;
