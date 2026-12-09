//! The job loop: claim due jobs up to the cap of the process until the stop signal.

use std::result;
use std::sync::Arc;

use mkc_store_interface::agent_sandboxes::BranchSandbox;
use tokio::sync::{Semaphore, watch};
use tokio::task::{JoinError, JoinSet};

use crate::error::Result;
use crate::store::write;
use crate::timing::{CLAIM, CLAIM_INTERVAL, after};
use crate::worker::Stop;

use super::service::JobParts;
use super::task;

/// Claim and run jobs until `stop` resolves, then stop the running jobs and wait for them to
/// release their claims.
pub(super) async fn run(parts: Arc<JobParts>, mut stop: Stop) {
    let slots = Arc::new(Semaphore::new(parts.per_process));
    let (stopping, _) = watch::channel(false);
    let mut jobs = JoinSet::new();
    loop {
        while let Some(result) = jobs.try_join_next() {
            report(result);
        }
        let free = slots.available_permits();
        if free > 0 {
            match claim(&parts, free).await {
                Ok(records) => {
                    for record in records {
                        let Ok(permit) = slots.clone().try_acquire_owned() else {
                            break;
                        };
                        let job = task::run(parts.clone(), record, permit, stopping.subscribe());
                        jobs.spawn(job);
                    }
                }
                Err(error) => tracing::error!(?error, "sandbox jobs were not claimed"),
            }
        }
        tokio::select! {
            biased;
            () = &mut stop => break,
            Some(result) = jobs.join_next(), if !jobs.is_empty() => report(result),
            () = parts.clock.sleep(CLAIM_INTERVAL) => {}
        }
    }
    stopping.send_replace(true);
    while let Some(result) = jobs.join_next().await {
        report(result);
    }
}

/// Claim up to `free` due jobs, each until the end of its first claim.
async fn claim(parts: &JobParts, free: usize) -> Result<Vec<BranchSandbox>> {
    let now = parts.runtime.now();
    let until = after(now, CLAIM);
    let limit = i64::try_from(free).unwrap_or(i64::MAX);
    write(&parts.store, "claim sandbox jobs", move |queries| {
        queries.claim_agent_sandbox_jobs(now, until, limit)
    })
    .await
}

fn report(result: result::Result<(), JoinError>) {
    if let Err(error) = result {
        tracing::error!(?error, "a sandbox job task failed");
    }
}
