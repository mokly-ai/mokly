//! The connect codes that the branch sandbox worker issues for each start of `mokly connect`.

use mkc_agent_sandboxes::codes::{CodeRequest, ConnectCodeIssuer};
use mkc_agent_sandboxes::error::{ErrorResultExt, Result};
use mkc_branch_sandbox::request::ConnectCode;

use super::service::{ConnectApi, ConnectService, SandboxStart};

impl ConnectCodeIssuer for ConnectService {
    fn issue(&self, request: &CodeRequest) -> Result<ConnectCode> {
        let start = SandboxStart {
            sandbox_id: request.sandbox_id,
            project_id: request.project_id,
            branch: request.branch.clone(),
        };
        let issued = self
            .create_code(&start)
            .context("issue a connect code for a branch sandbox")?;
        Ok(ConnectCode::new(issued.code))
    }
}
