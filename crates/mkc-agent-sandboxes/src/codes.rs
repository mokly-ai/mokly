//! The issue of connect codes, which the API implements over its connect service.

use mkc_branch_sandbox::request::ConnectCode;
use mkc_domain::ids::ProjectId;
use uuid::Uuid;

use crate::error::Result;

/// What a connect code binds: the sandbox record, its project and its agent branch.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CodeRequest {
    /// The record ID, which is the `sandbox_id` of the code.
    pub sandbox_id: Uuid,
    /// The project of the record.
    pub project_id: ProjectId,
    /// The name of the record's agent branch.
    pub branch: String,
}

/// The issue of a one-use connect code for each start of `mokly connect`.
#[unimock::unimock(api = ConnectCodeIssuerMock)]
pub trait ConnectCodeIssuer: Send + Sync {
    /// Store a new one-use code for the record and return it. The call blocks on the store.
    fn issue(&self, request: &CodeRequest) -> Result<ConnectCode>;
}
