//! The CLI version shared by exchange requests and ready status lines.

use mokly_model::output::semver::mokly_version;
use serde::Serialize;
use thiserror::Error;

/// An exact CLI SemVer of at most 255 UTF-8 bytes.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct CliVersion(String);

impl CliVersion {
    /// Check the length and grammar of the CLI version.
    pub fn new(value: impl Into<String>) -> Result<Self, CliVersionError> {
        let value = value.into();
        if !mokly_version(&value) {
            return Err(CliVersionError::Invalid);
        }
        Ok(Self(value))
    }

    /// Read the version, including any prerelease or build metadata.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// A value that cannot be a CLI version on the link.
#[derive(Debug, Eq, Error, PartialEq)]
pub enum CliVersionError {
    /// The value exceeds the length limit or breaks the SemVer grammar.
    #[error("[mokly-link/version] invalid CLI version")]
    Invalid,
}
