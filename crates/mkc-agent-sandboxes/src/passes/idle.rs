//! The idle pass: pause each running sandbox that is idle since the idle time or longer.

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_sandbox_jobs::SandboxCandidate;
use mkc_store_interface::agent_sandboxes::BranchSandboxState;

use crate::error::Result;
use crate::store::{read, write};
use crate::timing::{IDLE_AFTER, before};

use super::service::MinutePasses;

/// Pause each `running` record that runs no turn and whose idle time began at least the idle
/// time ago.
pub(super) async fn run(passes: &MinutePasses) -> Result<()> {
    let now = passes.runtime.now();
    let idle_since = before(now, IDLE_AFTER);
    let candidates = read(&passes.store, "read idle sandbox records", move |queries| {
        queries.idle_agent_sandboxes(now, idle_since)
    })
    .await?;
    for candidate in candidates {
        match pause(passes, candidate, now, idle_since).await {
            Ok(true) => tracing::info!(sandbox_id = %candidate.id, "an idle sandbox paused"),
            Ok(false) => {}
            Err(error) => {
                tracing::error!(sandbox_id = %candidate.id, ?error, "an idle sandbox did not pause")
            }
        }
    }
    Ok(())
}

/// Lock the workspace row, then its unpaused records, check the record again, and pause it.
async fn pause(
    passes: &MinutePasses,
    candidate: SandboxCandidate,
    now: DateTime<Utc>,
    idle_since: DateTime<Utc>,
) -> Result<bool> {
    let job = passes.runtime.id();
    write(
        &passes.store,
        "pause an idle sandbox record",
        move |queries| {
            queries.lock_agent_session_plan(candidate.workspace)?;
            let idle = queries
                .lock_unpaused_agent_sandboxes(candidate.workspace, now)?
                .into_iter()
                .any(|record| {
                    record.id == candidate.id
                        && record.state == BranchSandboxState::Running
                        && !record.busy
                        && record.idle_since <= idle_since
                });
            if !idle {
                return Ok(false);
            }
            queries.pause_agent_branch_sandbox(candidate.id, now, job)
        },
    )
    .await
}
