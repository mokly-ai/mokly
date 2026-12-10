//! The lost pass: settle each running sandbox whose link stays offline.

use chrono::{DateTime, Utc};
use mkc_branch_sandbox::outcome::ProviderState;
use mkc_store_interface::agent_sandbox_jobs::SandboxCandidate;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use mkc_store_interface::store::Queries;
use sandbox_interface::ProviderRef;
use uuid::Uuid;

use crate::error::Result;
use crate::records::{self, Guard, RecordKey};
use crate::store::{QueryResult, read, write};
use crate::timing::{OFFLINE_AFTER, before};

use super::service::MinutePasses;

/// What the pass did to a record.
#[derive(Clone, Copy, Debug)]
enum Settled {
    /// The provider paused the sandbox on its own, so the record is paused.
    Paused,
    /// The record ended as lost.
    Lost,
}

/// Check each `running` record whose current link is offline since the offline time or longer.
pub(super) async fn run(passes: &MinutePasses) -> Result<()> {
    let now = passes.runtime.now();
    let cutoff = before(now, OFFLINE_AFTER);
    let candidates = read(
        &passes.store,
        "read offline sandbox records",
        move |queries| queries.offline_agent_sandboxes(cutoff),
    )
    .await?;
    for candidate in candidates {
        let id = candidate.id;
        match settle(passes, candidate, now, cutoff).await {
            Ok(Some(Settled::Paused)) => {
                tracing::info!(sandbox_id = %id, "a sandbox that the provider paused is paused")
            }
            Ok(Some(Settled::Lost)) => {
                let cause = SandboxEndCause::Lost;
                tracing::warn!(sandbox_id = %id, ?cause, "a sandbox record ended")
            }
            Ok(None) => {}
            Err(error) => {
                tracing::error!(sandbox_id = %id, ?error, "an offline sandbox was not checked")
            }
        }
    }
    Ok(())
}

/// Ask the provider for the state of the record's sandbox. A paused sandbox makes the record
/// paused; any other answer ends it as lost. A provider failure leaves it to the next pass.
async fn settle(
    passes: &MinutePasses,
    candidate: SandboxCandidate,
    now: DateTime<Utc>,
    cutoff: DateTime<Utc>,
) -> Result<Option<Settled>> {
    let key = RecordKey {
        id: candidate.id,
        project_id: candidate.project_id,
        branch_id: candidate.agent_branch_id,
    };
    let record = write(
        &passes.store,
        "lock a running sandbox record",
        move |queries| records::lock(queries, key, Guard::Running),
    )
    .await?;
    let Some(record) = record else {
        return Ok(None);
    };
    let state = match record.provider_ref {
        Some(reference) => match passes.provider.inspect(ProviderRef::new(reference)).await {
            Ok(state) => state,
            Err(error) => {
                tracing::warn!(sandbox_id = %key.id, %error, "the provider did not report a sandbox");
                return Ok(None);
            }
        },
        None => ProviderState::Gone,
    };
    let job = passes.runtime.id();
    let turns = passes.turns.clone();
    write(
        &passes.store,
        "settle an offline sandbox record",
        move |queries| {
            if records::lock(queries, key, Guard::Running)?.is_none()
                || !offline(queries, key.id, cutoff)?
            {
                return Ok(None);
            }
            Ok(match state {
                ProviderState::Paused => queries
                    .pause_agent_branch_sandbox(key.id, now, job)?
                    .then_some(Settled::Paused),
                ProviderState::Running | ProviderState::Gone => records::end_locked(
                    queries,
                    turns.as_deref(),
                    key,
                    SandboxEndCause::Lost,
                    now,
                    job,
                )?
                .then_some(Settled::Lost),
            })
        },
    )
    .await
}

/// Whether the record's current link is still offline since `cutoff` or earlier.
fn offline(queries: &mut dyn Queries, id: Uuid, cutoff: DateTime<Utc>) -> QueryResult<bool> {
    Ok(queries
        .connect_link_state(id)?
        .is_some_and(|link| !link.online && link.online_changed_at <= cutoff))
}
