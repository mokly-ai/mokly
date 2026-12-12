//! The renewal pass: renew the provider timeout of each running sandbox.
//!
//! The provider pauses a sandbox on its own when nobody renews its timeout, so a sandbox never
//! runs unwatched when every replica stops.

use chrono::{DateTime, Utc};
use mkc_branch_sandbox::outcome::ResumeOutcome;
use mkc_store_interface::agent_sandbox_jobs::SandboxRenewal;
use mkc_store_interface::agent_sandboxes::{BranchSandboxState, SandboxEndCause};
use sandbox_interface::ProviderRef;

use crate::error::Result;
use crate::records::{self, Guard, RecordKey};
use crate::store::{read, write};
use crate::timing::{RENEW_AFTER, before};

use super::service::MinutePasses;

/// Renew the provider timeout of each `running` record whose last renewal is at least the
/// renewal age old. A running record has no job. A starting record is left to its job, whose
/// provider calls renew the timeout and which records each renewal.
pub(super) async fn run(passes: &MinutePasses) -> Result<()> {
    let now = passes.runtime.now();
    let cutoff = before(now, RENEW_AFTER);
    let due = read(
        &passes.store,
        "read sandbox timeouts due for renewal",
        move |queries| queries.agent_sandbox_renewals_due(cutoff),
    )
    .await?;
    for renewal in due {
        let id = renewal.id;
        if let Err(error) = renew(passes, renewal, now).await {
            tracing::error!(sandbox_id = %id, ?error, "a sandbox timeout was not renewed");
        }
    }
    Ok(())
}

/// Resume the sandbox of a running record, which renews its provider timeout, and record the
/// renewal at `now`, the time of the pass before the provider call. A gone sandbox ends the
/// record as lost.
async fn renew(passes: &MinutePasses, renewal: SandboxRenewal, now: DateTime<Utc>) -> Result<()> {
    let id = renewal.id;
    let record = read(&passes.store, "read a sandbox record", move |queries| {
        queries.agent_branch_sandbox(id)
    })
    .await?;
    let Some(record) = record.filter(|record| record.state == BranchSandboxState::Running) else {
        return Ok(());
    };
    match passes
        .provider
        .resume(ProviderRef::new(renewal.provider_ref))
        .await
    {
        Ok(ResumeOutcome::Running) => {
            let interval = passes.runtime.id();
            write(
                &passes.store,
                "record a sandbox timeout renewal",
                move |queries| queries.record_agent_sandbox_renewal(id, now, interval),
            )
            .await?;
        }
        Ok(ResumeOutcome::Gone) => {
            let key = RecordKey {
                id,
                project_id: record.project_id,
                branch_id: record.agent_branch_id,
            };
            let (cause, job) = (SandboxEndCause::Lost, passes.runtime.id());
            let turns = passes.turns.clone();
            let ended = write(&passes.store, "end a gone sandbox record", move |queries| {
                records::end(
                    queries,
                    turns.as_deref(),
                    key,
                    Guard::Running,
                    cause,
                    now,
                    job,
                )
            })
            .await?;
            if ended {
                tracing::warn!(sandbox_id = %id, ?cause, "a sandbox record ended");
            }
        }
        Err(error) => {
            tracing::warn!(sandbox_id = %id, %error, "the provider did not renew a sandbox timeout")
        }
    }
    Ok(())
}
