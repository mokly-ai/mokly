//! Request values of the branch sandbox operations.
//!
//! The worker passes values that the API already validated when it stored
//! them: the repository, the branch names and the configuration path. This
//! crate passes them on as direct process arguments, never through a shell.

use std::fmt;
use std::time::Duration;

use uuid::Uuid;

/// The sandbox record whose provider sandbox a create makes and a find finds.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct SandboxRecord {
    /// The record ID. It is also the provider sandbox ID, the `--name` of
    /// `mokly connect` and the `sandbox_id` of connect codes and links.
    pub id: Uuid,
    /// The ID of the record's provider create operation.
    pub create_operation_id: Uuid,
    /// The project of the record's branch, the platform owner at the provider.
    pub project_id: Uuid,
}

/// The clone of the work tree of one sandbox.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CheckoutRequest {
    /// The GitHub repository as `owner/name`.
    pub repository: String,
    /// The branch that a first start clones at its newest commit.
    pub start_branch: String,
    /// The agent branch that the work tree is on after the check out.
    pub agent_branch: String,
    /// Clone the agent branch when GitHub has it, for a start after a lost sandbox.
    pub prefer_pushed: bool,
    /// A Contents read token of the repository.
    pub token: CloneToken,
}

/// The start of `mokly connect` in one sandbox.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ConnectRequest {
    /// The record ID, which connect gets as `--name`.
    pub record_id: Uuid,
    /// The configuration path relative to the repository root.
    pub config_path: String,
    /// The exchange URL on the API origin, which connect gets in `MOKLY_ENDPOINT`.
    pub endpoint: String,
    /// The one-use code, which connect gets in `MOKLY_CONNECT_CODE`.
    pub code: ConnectCode,
}

/// The dependency install of one work tree.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InstallRequest {
    /// The configuration path relative to the repository root. The search
    /// for a tracked lockfile starts in its folder.
    pub config_path: String,
    /// The time that the whole install step may take.
    pub time_limit: Duration,
}

/// A GitHub token that only the clone credential file holds.
#[derive(Clone, Eq, PartialEq)]
pub struct CloneToken(String);

impl CloneToken {
    /// Wrap a token.
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    /// Borrow the token for the credential file.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for CloneToken {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("[redacted]")
    }
}

/// A one-use connect code that only the environment of `mokly connect` holds.
#[derive(Clone, Eq, PartialEq)]
pub struct ConnectCode(String);

impl ConnectCode {
    /// Wrap a code.
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    /// Borrow the code for the environment of `mokly connect`.
    pub fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for ConnectCode {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("[redacted]")
    }
}
