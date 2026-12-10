//! The job loop of one process and what it needs from the API.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_github_interface::credentials::Tokens;
use mkc_store_interface::store::Store;

use crate::clock::Clock;
use crate::codes::ConnectCodeIssuer;
use crate::turns::SandboxTurns;
use crate::worker::Stop;

use super::claims;

/// The provider jobs of the sandbox records.
#[unimock::unimock(api = SandboxJobsMock)]
#[async_trait]
pub trait SandboxJobs: Send + Sync {
    /// Claim due jobs up to the cap of the process and run each in its own task until `stop`
    /// resolves. Then stop claiming, stop the running jobs and release their claims, so that
    /// another replica takes them at once.
    async fn run(&self, stop: Stop);
}

/// What the jobs need from the API.
pub struct JobParts {
    /// The store of the records, their links and the repository access rule.
    pub store: Arc<dyn Store>,
    /// The current time and new job IDs.
    pub runtime: Arc<dyn Runtime>,
    /// The waits of the job loop, the claim renewal and the link wait.
    pub clock: Arc<dyn Clock>,
    /// The provider of the branch sandboxes.
    pub provider: Arc<dyn BranchSandboxProvider>,
    /// The GitHub tokens, for the Contents read token of the clone.
    pub tokens: Arc<dyn Tokens>,
    /// The connect codes of `mokly connect`.
    pub codes: Arc<dyn ConnectCodeIssuer>,
    /// The API's turn work after a sandbox starts running.
    pub turns: Option<Arc<dyn SandboxTurns>>,
    /// The jobs that one process runs at once.
    pub per_process: usize,
    /// The API origin, whose `/v1/connect/exchange` route `mokly connect` calls.
    pub api_origin: String,
}

/// The job loop of one process.
pub struct JobRunner {
    parts: Arc<JobParts>,
}

impl JobRunner {
    /// Build the job loop of one process from its parts.
    pub fn new(parts: JobParts) -> Self {
        Self {
            parts: Arc::new(parts),
        }
    }
}

#[async_trait]
impl SandboxJobs for JobRunner {
    async fn run(&self, stop: Stop) {
        claims::run(self.parts.clone(), stop).await;
    }
}
