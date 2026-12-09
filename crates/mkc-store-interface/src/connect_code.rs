//! Hashed connect codes and their conditional consumption.

use chrono::{DateTime, Utc};
use mkc_domain::ids::ProjectId;
use uuid::Uuid;

use crate::error::Result;

/// Stored binding of a one-use code to a branch sandbox.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ConnectCode {
    /// SHA-256 of the plaintext code.
    pub code_hash: String,
    /// Sandbox that receives the code.
    pub sandbox_id: Uuid,
    /// Project that owns the sandbox.
    pub project_id: ProjectId,
    /// Branch that the sandbox serves.
    pub branch: String,
    /// Time at which the service issued the code.
    pub created_at: DateTime<Utc>,
    /// Exclusive deadline for using the code.
    pub expires_at: DateTime<Utc>,
    /// Time at which an exchange used the code, if any.
    pub used_at: Option<DateTime<Utc>>,
}

/// Connect code queries within the caller's transaction.
#[unimock::unimock(api = ConnectCodesMock)]
pub trait ConnectCodes {
    /// Insert a fresh code digest and its binding.
    fn insert_connect_code(&mut self, value: &ConnectCode) -> Result<()>;
    /// Read a code by digest and lock its row until the transaction ends.
    fn connect_code(&mut self, code_hash: &str) -> Result<Option<ConnectCode>>;
    /// Mark an unused, unexpired code used and report whether the update succeeded.
    fn consume_connect_code(&mut self, code_hash: &str, now: DateTime<Utc>) -> Result<bool>;
}
