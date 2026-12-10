//! The meter: charge the unpaused time of the sandboxes to the pools of their workspaces.
//!
//! Each interval of a record carries a charge mark. The meter charges the time from the mark,
//! moves the mark in the same transaction, and pauses every unpaused record of a workspace
//! whose sandbox time is spent.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_store_interface::agent_sandbox_intervals::SandboxInterval;
use mkc_store_interface::agent_sandboxes::UnpausedSandbox;
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::Result;
use crate::store::{QueryResult, read, write};
use crate::timing::{METER_BATCH, after};
use crate::turns::SandboxTurns;

use super::service::MinutePasses;

/// Charge each interval that has time to charge.
pub(super) async fn run(passes: &MinutePasses) -> Result<()> {
    let now = passes.runtime.now();
    let due = read(
        &passes.store,
        "read due sandbox intervals",
        move |queries| queries.due_agent_sandbox_intervals(now, METER_BATCH),
    )
    .await?;
    for interval in due {
        let (id, sandbox) = (interval.id, interval.sandbox_id);
        let entitlements = passes.entitlements.clone();
        let runtime = passes.runtime.clone();
        let turns = passes.turns.clone();
        let charged = write(&passes.store, "charge a sandbox interval", move |queries| {
            charge(
                queries,
                entitlements.as_ref(),
                runtime.as_ref(),
                turns.as_deref(),
                &interval,
                now,
            )
        })
        .await;
        match charged {
            Ok(paused) => {
                for record in paused {
                    tracing::info!(
                        sandbox_id = %record.id,
                        "a sandbox paused: its workspace has no sandbox time"
                    );
                }
            }
            Err(error) => tracing::error!(
                interval_id = %id,
                sandbox_id = %sandbox,
                ?error,
                "a sandbox interval was not charged"
            ),
        }
    }
    Ok(())
}

/// Lock the workspace row, then its unpaused records, then the interval. Charge the interval
/// from its mark to the new mark and move the mark. Return the records that the charge paused.
///
/// An open interval charges its whole seconds only, up to the earlier of `now` and its timeout
/// end, because the provider pauses the sandbox at that end on its own. A closed interval charges
/// up to its end. Each charge takes an ID made from the interval and its mark, so a repeated
/// charge of the same part charges nothing again.
fn charge(
    queries: &mut dyn Queries,
    entitlements: &dyn Entitlements,
    runtime: &dyn Runtime,
    turns: Option<&dyn SandboxTurns>,
    due: &SandboxInterval,
    now: DateTime<Utc>,
) -> QueryResult<Vec<UnpausedSandbox>> {
    queries.lock_agent_billing(due.workspace)?;
    let unpaused = queries.lock_unpaused_agent_sandboxes(due.workspace, now)?;
    let Some(interval) = queries.lock_agent_sandbox_interval(due.id)? else {
        return Ok(Vec::new());
    };
    let mark = interval.charged_until;
    let until = match interval.ended_at {
        Some(end) => end,
        None => {
            let limit = now.min(interval.timeout_end);
            after(mark, TimeDelta::seconds((limit - mark).num_seconds()))
        }
    };
    if until <= mark {
        return Ok(Vec::new());
    }
    let mut spent = false;
    if (until - mark).num_seconds() > 0 {
        let part = Uuid::new_v5(&interval.id, &mark.timestamp_micros().to_be_bytes());
        let charge = entitlements
            .charge_sandbox_time(
                queries,
                part,
                interval.workspace,
                interval.agent_branch_id,
                mark,
                until,
            )
            .context("charge sandbox time")?;
        spent = charge.pool.minutes_spent;
    }
    queries.move_agent_sandbox_interval_charge(interval.id, until)?;
    let mut paused = Vec::new();
    if spent {
        for record in unpaused {
            if queries.pause_agent_branch_sandbox(record.id, now, runtime.id())? {
                paused.push(record);
            }
        }
    }
    if let Some(turns) = turns
        && !paused.is_empty()
    {
        turns.minutes_spent(queries, &paused, now)?;
    }
    Ok(paused)
}

#[cfg(test)]
#[path = "_tests_/meter_tests.rs"]
mod tests;
