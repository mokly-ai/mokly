//! Concurrent build claims, bounded hand-off and independent reconciliation.

use std::future::{self, Future};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use mkc_publications::build_reconciliation::BuildReconciler;
use mkc_publications::build_worker::service::{BuildClaim, BuildShutdown, BuildWorker};
use tokio::task::JoinSet;

use crate::check_runtime::CheckClock;
use crate::github_runtime::WorkerLoop;

const HANDOFF_LIMIT: Duration = Duration::from_secs(15);

pub(crate) struct BuildWorkerLoop {
    pub(crate) worker: Option<Arc<dyn BuildWorker>>,
    pub(crate) clock: Arc<dyn CheckClock>,
    /// The pause after a claim that finds no build; production waits two seconds.
    pub(crate) interval: Duration,
    pub(crate) shutdown: BuildShutdown,
}

impl WorkerLoop for BuildWorkerLoop {
    fn run(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            let Some(worker) = &self.worker else {
                return self.shutdown.wait().await;
            };
            tokio::select! {
                () = self.claim_and_drain(worker) => {},
                () = self.handoff_deadline() => tracing::warn!("build shutdown hand-off reached its time limit"),
            }
        })
    }
}

impl BuildWorkerLoop {
    async fn claim_and_drain(&self, worker: &Arc<dyn BuildWorker>) {
        let mut attempts = JoinSet::new();
        while !self.shutdown.requested() {
            while let Some(result) = attempts.try_join_next() {
                report_task(result);
            }
            let claimant = worker.clone();
            let shutdown = self.shutdown.clone();
            match tokio::task::spawn_blocking(move || {
                if shutdown.requested() {
                    return Ok(BuildClaim::Idle);
                }
                match claimant.claim() {
                    Ok(BuildClaim::Attempt(attempt)) if shutdown.requested() => {
                        if let Err(error) = claimant.stop_claimed_attempt(*attempt) {
                            tracing::error!(?error, "stop claimed build failed");
                        }
                        Ok(BuildClaim::Handled)
                    }
                    claim => claim,
                }
            })
            .await
            {
                Ok(Ok(BuildClaim::Attempt(attempt))) => {
                    let worker = worker.clone();
                    let shutdown = self.shutdown.clone();
                    attempts.spawn(async move {
                        if let Err(error) = worker.execute(*attempt, shutdown).await {
                            tracing::error!(?error, "build attempt failed");
                        }
                    });
                    continue;
                }
                Ok(Ok(BuildClaim::Handled)) => continue,
                Ok(Ok(BuildClaim::Idle)) => {}
                Ok(Err(error)) => tracing::error!(?error, "build claim failed"),
                Err(error) => tracing::error!(?error, "build claim task failed"),
            }
            if self.shutdown.requested() {
                break;
            }
            tokio::select! {
                () = self.shutdown.wait() => break,
                result = attempts.join_next(), if !attempts.is_empty() => {
                    if let Some(result) = result { report_task(result); }
                }
                () = self.clock.sleep(self.interval) => {},
            }
        }
        while let Some(result) = attempts.join_next().await {
            report_task(result);
        }
    }

    async fn handoff_deadline(&self) {
        self.shutdown.wait().await;
        tokio::time::sleep(HANDOFF_LIMIT).await;
    }
}

fn report_task(result: Result<(), tokio::task::JoinError>) {
    if let Err(error) = result {
        tracing::error!(?error, "build execution task failed");
    }
}

pub(crate) struct BuildReconciliationLoop {
    pub(crate) reconciler: Option<Arc<dyn BuildReconciler>>,
    pub(crate) clock: Arc<dyn CheckClock>,
}

impl WorkerLoop for BuildReconciliationLoop {
    fn run(&self) -> Pin<Box<dyn Future<Output = ()> + Send + '_>> {
        Box::pin(async {
            let Some(reconciler) = &self.reconciler else {
                return future::pending().await;
            };
            loop {
                if let Err(error) = reconciler.reconcile().await {
                    tracing::error!(?error, "build sandbox reconciliation failed");
                }
                self.clock.sleep(Duration::from_secs(300)).await;
            }
        })
    }
}

#[cfg(test)]
#[path = "_tests_/build_runtime_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/build_runtime_claim_tests.rs"]
mod claim_tests;
