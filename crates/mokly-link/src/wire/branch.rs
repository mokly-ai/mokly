//! The current branch reported on the link.

use mokly_model::output::validation::text;
use serde::Serialize;
use thiserror::Error;

const BRANCH_BYTES: usize = 255;

/// A nonempty branch of at most 255 UTF-8 bytes with no control characters.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(transparent)]
pub struct Branch(String);

impl Branch {
    /// Check the branch name before reporting it on the link.
    pub fn new(value: impl Into<String>) -> Result<Self, BranchError> {
        let value = value.into();
        if !text(&value, BRANCH_BYTES) {
            return Err(BranchError::Invalid);
        }
        Ok(Self(value))
    }

    /// Read the branch name.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

/// A value that cannot be reported as a branch on the link.
#[derive(Debug, Eq, Error, PartialEq)]
pub enum BranchError {
    /// The name breaks the length or character rules.
    #[error("[mokly-link/branch] invalid branch name")]
    Invalid,
}
