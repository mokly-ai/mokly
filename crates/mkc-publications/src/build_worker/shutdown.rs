//! Requeue dropped work and release claims that returned during shutdown.

use std::sync::Arc;
use std::sync::atomic::Ordering;

use mkc_auth::runtime::Runtime;
use mkc_domain::ids::BuildId;
use tokio::runtime::Handle;
use uuid::Uuid;

use crate::error::{ErrorResultExt, Result};
use crate::transaction::Transactions;

use super::lease::release_lease;
use super::service::{BuildShutdown, ClaimedBuild, DatabaseBuildWorker, Execution};
use super::sink::{AttemptSink, lost};

impl DatabaseBuildWorker {
    pub(super) fn stop_claim(&self, attempt: ClaimedBuild) -> Result<()> {
        let build = attempt.build.id;
        let lease = attempt.build.lease_token.ok_or_else(lost)?;
        let transactions = self.transactions.as_ref();
        let runtime = self.runtime.as_ref();
        match attempt.execution {
            Execution::Start(_) => requeue(transactions, runtime, build, lease).map(|_| ()),
            Execution::Resume => release_lease(transactions, runtime, build, lease),
        }
    }
}

impl AttemptSink {
    pub(super) fn requeue(&self) -> Result<bool> {
        requeue(
            self.transactions.as_ref(),
            self.runtime.as_ref(),
            self.build,
            self.lease,
        )
    }
}

fn requeue(
    transactions: &dyn Transactions,
    runtime: &dyn Runtime,
    build: BuildId,
    lease: Uuid,
) -> Result<bool> {
    let mut requeued = false;
    transactions.run(false, &mut |queries| {
        requeued = queries
            .requeue_stopped_build(build, lease, &|| runtime.now())
            .context("requeue stopped build")?;
        Ok(())
    })?;
    Ok(requeued)
}

/// Start the fenced requeue even if the hand-off limit drops the attempt task.
pub(super) struct RequeueOnStopDrop<'a> {
    shutdown: &'a BuildShutdown,
    control: Option<Arc<AttemptSink>>,
    runtime: Option<Handle>,
}

impl<'a> RequeueOnStopDrop<'a> {
    pub(super) fn new(shutdown: &'a BuildShutdown, control: Arc<AttemptSink>) -> Self {
        Self {
            shutdown,
            control: Some(control),
            runtime: Handle::try_current().ok(),
        }
    }

    pub(super) fn disarm(&mut self) {
        self.control = None;
    }
}

impl Drop for RequeueOnStopDrop<'_> {
    fn drop(&mut self) {
        if self.shutdown.requested()
            && let Some(control) = self.control.take()
            && !control.launch_intent.load(Ordering::Acquire)
            && let Some(runtime) = &self.runtime
        {
            control.stop_writes();
            runtime.spawn_blocking(move || {
                if control.requeue().is_err() {
                    tracing::warn!(build_id = %control.build, "stopped build could not be requeued");
                }
            });
        }
    }
}
