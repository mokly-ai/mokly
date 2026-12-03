//! Worker contracts and composition over injectable runtime boundaries.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use mkc_auth::runtime::Runtime;
use mkc_build_interface::runner::BuildRunner;
use mkc_build_interface::secret::Secret;
use mkc_github_interface::credentials::Tokens;
use mkc_store_interface::build::Build;
use tokio::sync::watch;
use tokio::sync::{OwnedSemaphorePermit, Semaphore};

use crate::error::Result;
use crate::transaction::Transactions;

/// Async waiting seam; the UTC clock and entropy come from Runtime.
#[unimock::unimock(api = BuildLeaseClockMock)]
pub trait BuildLeaseClock: Send + Sync {
    /// Wait before renewing an active attempt.
    fn sleep(&self, duration: Duration) -> Pin<Box<dyn Future<Output = ()> + Send + '_>>;
}

/// Runtime timer used only by the composition root.
pub struct TokioBuildLeaseClock;

impl BuildLeaseClock for TokioBuildLeaseClock {
    fn sleep(&self, duration: Duration) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(tokio::time::sleep(duration))
    }
}

/// One claim's result; a recovery or refusal needs no runner.
pub enum BuildClaim {
    /// No due build or no process slot.
    Idle,
    /// A claimed row was recovered or refused in the same transaction.
    Handled,
    /// A started or taken-over attempt owns a process slot until execution ends.
    Attempt(Box<ClaimedBuild>),
}

/// Secret-bearing execution handle; deliberately has no Debug or serialization.
pub struct ClaimedBuild {
    pub(super) build: Build,
    pub(super) execution: Execution,
    pub(super) _permit: OwnedSemaphorePermit,
}

pub(super) enum Execution {
    Start(FirstRun),
    Resume,
}

pub(super) struct FirstRun {
    pub(super) upload_token: Secret,
    pub(super) installation: i64,
    pub(super) repository: i64,
    pub(super) repository_name: String,
}

/// One-way notification for stopping claims and handing off active builds.
#[derive(Clone)]
pub struct BuildShutdown(watch::Sender<bool>);

impl Default for BuildShutdown {
    fn default() -> Self {
        Self(watch::Sender::new(false))
    }
}

impl BuildShutdown {
    /// Stop claims and signal the active attempts.
    pub fn request(&self) {
        self.0.send_if_modified(|requested| {
            let changed = !*requested;
            *requested = true;
            changed
        });
    }

    /// Whether the stop request has already arrived.
    pub fn requested(&self) -> bool {
        *self.0.borrow()
    }

    /// Wait for a stop request, including one sent before the wait began.
    pub async fn wait(&self) {
        let _ = self.0.subscribe().wait_for(|requested| *requested).await;
    }
}

/// Durable worker; synchronous claims run off the async reactor.
#[unimock::unimock(api = BuildWorkerMock)]
#[async_trait]
pub trait BuildWorker: Send + Sync {
    /// Claim, take over, recover, reject or start one row atomically.
    fn claim(&self) -> Result<BuildClaim>;
    /// Requeue a start that shutdown prevents from running, or release a takeover.
    fn stop_claimed_attempt(&self, attempt: ClaimedBuild) -> Result<()>;
    /// Run one owned attempt until it ends, loses its lease or receives shutdown.
    async fn execute(&self, attempt: ClaimedBuild, shutdown: BuildShutdown) -> Result<()>;
}

/// Nonsecret worker limits and upload origin.
#[derive(Clone)]
pub struct BuildWorkerConfig {
    /// Existing API origin used for the project's full upload endpoint.
    pub api_origin: String,
    /// Concurrent attempts in this process, validated to 1 through 16.
    pub per_process: usize,
}

/// Composition seam returning the runtime worker as a trait object.
pub trait BuildWorkerFactory {
    /// Construct one process's worker and concurrency limiter.
    fn create(&self, config: BuildWorkerConfig) -> Arc<dyn BuildWorker>;
}

/// Worker composition owns no provider-specific implementation.
pub struct DatabaseBuildWorkerFactory {
    /// Query-only transactions.
    pub transactions: Arc<dyn Transactions>,
    /// Secure entropy before retries; fresh lease time after ownership locks.
    pub runtime: Arc<dyn Runtime>,
    /// Uncached repository Contents-read credentials.
    pub credentials: Arc<dyn Tokens>,
    /// Isolated attempt runner.
    pub runner: Arc<dyn BuildRunner>,
    /// Lease interval timer.
    pub clock: Arc<dyn BuildLeaseClock>,
}

pub(super) struct DatabaseBuildWorker {
    pub(super) transactions: Arc<dyn Transactions>,
    pub(super) runtime: Arc<dyn Runtime>,
    pub(super) credentials: Arc<dyn Tokens>,
    pub(super) runner: Arc<dyn BuildRunner>,
    pub(super) clock: Arc<dyn BuildLeaseClock>,
    pub(super) slots: Arc<Semaphore>,
    pub(super) config: BuildWorkerConfig,
}

impl BuildWorkerFactory for DatabaseBuildWorkerFactory {
    fn create(&self, config: BuildWorkerConfig) -> Arc<dyn BuildWorker> {
        Arc::new(DatabaseBuildWorker {
            transactions: self.transactions.clone(),
            runtime: self.runtime.clone(),
            credentials: self.credentials.clone(),
            runner: self.runner.clone(),
            clock: self.clock.clone(),
            slots: Arc::new(Semaphore::new(config.per_process)),
            config,
        })
    }
}

#[async_trait]
impl BuildWorker for DatabaseBuildWorker {
    fn claim(&self) -> Result<BuildClaim> {
        self.claim_attempt()
    }

    fn stop_claimed_attempt(&self, attempt: ClaimedBuild) -> Result<()> {
        self.stop_claim(attempt)
    }

    async fn execute(&self, attempt: ClaimedBuild, shutdown: BuildShutdown) -> Result<()> {
        self.run_attempt(attempt, shutdown).await
    }
}
