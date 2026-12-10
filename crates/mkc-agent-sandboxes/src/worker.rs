//! The worker of one API process: the job loop, the minute passes and the reconciler.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_branch_sandbox::provider::BranchSandboxProvider;
use mkc_github_interface::credentials::Tokens;
use mkc_store_interface::store::Store;

use crate::clock::Clock;
use crate::codes::ConnectCodeIssuer;
use crate::jobs::service::{JobParts, JobRunner, SandboxJobs};
use crate::passes::service::{MinutePasses, SandboxPasses};
use crate::reconciler::{InventoryReconciler, SandboxReconciler};
use crate::timing::{PASS_INTERVAL, RECONCILE_INTERVAL};
use crate::turns::SandboxTurns;

/// The signal that ends a loop: the loop returns once the future resolves.
pub type Stop = Pin<Box<dyn Future<Output = ()> + Send>>;

/// The sandbox worker of one API process.
#[unimock::unimock(api = SandboxWorkerMock)]
#[async_trait]
pub trait SandboxWorker: Send + Sync {
    /// Run the job loop, the minute passes each minute and the reconciler every five minutes
    /// until `stop` resolves. The job loop then stops claiming, stops its running jobs and
    /// releases their claims before this returns.
    async fn run(&self, stop: Stop);
}

/// The three loops of the worker.
pub struct WorkerLoops {
    /// The provider jobs.
    pub jobs: Arc<dyn SandboxJobs>,
    /// The minute passes.
    pub passes: Arc<dyn SandboxPasses>,
    /// The reconciler of the provider inventory.
    pub reconciler: Arc<dyn SandboxReconciler>,
    /// The waits between two runs of the passes and of the reconciler.
    pub clock: Arc<dyn Clock>,
}

#[async_trait]
impl SandboxWorker for WorkerLoops {
    async fn run(&self, stop: Stop) {
        let passes = async {
            loop {
                self.passes.run_once().await;
                self.clock.sleep(PASS_INTERVAL).await;
            }
        };
        let reconciler = async {
            loop {
                match self.reconciler.reconcile().await {
                    Ok(destroyed) => {
                        tracing::debug!(destroyed, "the branch sandbox inventory was reconciled")
                    }
                    Err(error) => {
                        tracing::error!(?error, "the branch sandbox inventory was not reconciled")
                    }
                }
                self.clock.sleep(RECONCILE_INTERVAL).await;
            }
        };
        tokio::select! {
            () = self.jobs.run(stop) => {}
            _ = passes => {}
            _ = reconciler => {}
        }
    }
}

/// What the worker needs from the API.
pub struct WorkerParts {
    /// The store of the records, their links, their intervals and the usage ledger.
    pub store: Arc<dyn Store>,
    /// The current time and new IDs.
    pub runtime: Arc<dyn Runtime>,
    /// The waits of the loops.
    pub clock: Arc<dyn Clock>,
    /// The provider of the branch sandboxes.
    pub provider: Arc<dyn BranchSandboxProvider>,
    /// The GitHub tokens, for the Contents read token of the clone.
    pub tokens: Arc<dyn Tokens>,
    /// The connect codes of `mokly connect`.
    pub codes: Arc<dyn ConnectCodeIssuer>,
    /// The API's turn work when a sandbox starts, pauses for spent minutes, or ends.
    pub turns: Option<Arc<dyn SandboxTurns>>,
    /// The pools that pay for the sandbox time.
    pub entitlements: Arc<dyn Entitlements>,
    /// The jobs that one process runs at once.
    pub per_process: usize,
    /// The API origin, whose `/v1/connect/exchange` route `mokly connect` calls.
    pub api_origin: String,
}

impl WorkerParts {
    /// Compose the worker of one process.
    pub fn compose(self) -> Arc<dyn SandboxWorker> {
        let jobs = JobRunner::new(JobParts {
            store: self.store.clone(),
            runtime: self.runtime.clone(),
            clock: self.clock.clone(),
            provider: self.provider.clone(),
            tokens: self.tokens,
            codes: self.codes,
            turns: self.turns.clone(),
            per_process: self.per_process,
            api_origin: self.api_origin,
        });
        let passes = MinutePasses {
            turns: self.turns,
            store: self.store.clone(),
            runtime: self.runtime.clone(),
            provider: self.provider.clone(),
            entitlements: self.entitlements,
        };
        let reconciler = InventoryReconciler {
            store: self.store,
            provider: self.provider,
        };
        Arc::new(WorkerLoops {
            jobs: Arc::new(jobs),
            passes: Arc::new(passes),
            reconciler: Arc::new(reconciler),
            clock: self.clock,
        })
    }
}

#[cfg(test)]
#[path = "_tests_/worker_tests.rs"]
mod tests;
