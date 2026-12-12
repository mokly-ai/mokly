//! The claim of a running job, renewed while the job runs.

use crate::store::write;
use crate::timing::{CLAIM, CLAIM_RENEWAL, after};

use super::run::JobRun;

/// Renew the job's claim until it is lost, then return.
///
/// The claim is lost when a renewal finds another job on the record, or when the claim ends
/// before a renewal succeeds.
pub(super) async fn keep(run: &JobRun) {
    let parts = &run.parts;
    let (id, job) = (run.record.id, run.job.id);
    let mut expiry = run.job.claimed_until.unwrap_or_else(|| parts.runtime.now());
    loop {
        parts.clock.sleep(CLAIM_RENEWAL).await;
        let now = parts.runtime.now();
        if now >= expiry {
            return;
        }
        let until = after(now, CLAIM);
        let renewed = write(&parts.store, "renew a sandbox job claim", move |queries| {
            queries.extend_agent_sandbox_job(id, job, until)
        })
        .await;
        match renewed {
            Ok(true) => expiry = until,
            Ok(false) => return,
            Err(error) => {
                tracing::warn!(sandbox_id = %id, ?error, "a sandbox job claim was not renewed")
            }
        }
    }
}
