//! Credential types with redacted debug output and explicit access to values.

use std::fmt;

use serde::Serialize;

use super::{AnswerError, RequestError};

/// One-use code that a machine exchanges for a link token.
#[derive(Clone, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct ConnectCode(String);

impl ConnectCode {
    /// Check the code grammar and keep the value in memory.
    pub fn new(value: impl Into<String>) -> Result<Self, RequestError> {
        let value = value.into();
        if value.is_empty()
            || value.len() > 256
            || !value
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || b"-_".contains(&byte))
        {
            return Err(RequestError::InvalidField { field: "code" });
        }
        Ok(Self(value))
    }

    /// Read the credential to write it to the exchange body.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for ConnectCode {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("ConnectCode([redacted])")
    }
}

/// Bearer token that authenticates a WebSocket upgrade.
#[derive(Clone, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct LinkToken(String);

impl LinkToken {
    /// Check the bearer-token grammar and keep the value in memory.
    pub fn new(value: impl Into<String>) -> Result<Self, AnswerError> {
        let value = value.into();
        let digits = value.trim_end_matches('=');
        if digits.is_empty()
            || value.len() > 512
            || !digits
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || b"._~+/-".contains(&byte))
        {
            return Err(AnswerError::LinkToken);
        }
        Ok(Self(value))
    }

    /// Read the credential to supply it in the upgrade header.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for LinkToken {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("LinkToken([redacted])")
    }
}
