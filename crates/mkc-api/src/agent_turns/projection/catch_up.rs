//! Drain the receipts already accepted when the finalizer locked the runner state rows.

use std::collections::{BTreeSet, HashSet};

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_receipt_projection::{CursorClaim, ReceiptRunner};
use mkc_store_interface::agent_turns::RunningAgentTurn;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::apply::PendingBatch;
use super::diagnostics;

pub(in super::super) fn run(
    queries: &mut dyn Queries,
    runners: &[ReceiptRunner],
    sandboxes: &[Uuid],
    branches: &[Uuid],
    fallback: &[RunningAgentTurn],
    at: DateTime<Utc>,
) -> Result<()> {
    let mut pending = Vec::new();
    let mut turns: BTreeSet<_> = fallback.iter().map(|turn| turn.id).collect();
    for runner in runners {
        let mut batch = None;
        let result = queries.savepoint(&mut |queries| {
            batch = PendingBatch::load(queries, &runner.id, CursorClaim::Wait, i64::MAX, at)?;
            Ok(())
        })?;
        match (result, batch) {
            (Ok(()), Some(batch)) => {
                turns.extend(batch.turn_ids());
                pending.push((runner, batch));
            }
            (Ok(()), None) => {}
            (Err(error), _) => diagnostics::failed(runner, &error, "catch-up"),
        }
    }

    if !pending.is_empty() {
        queries.lock_sandbox_runner_commands(sandboxes)?;
    }
    queries.lock_agent_projection_turns(sandboxes, &turns.into_iter().collect::<Vec<_>>())?;
    let sessions: HashSet<_> = queries
        .lock_agent_branch_sessions(branches)?
        .into_iter()
        .collect();
    for (runner, batch) in pending {
        let mut batch = Some(batch);
        let result = queries.savepoint(&mut |queries| {
            if let Some(batch) = batch.take() {
                batch.delete_commands(queries)?;
                let turns =
                    queries.lock_agent_projection_turns(&[runner.sandbox_id], batch.turn_ids())?;
                let result = batch.write(queries, &runner.id, &turns, &sessions)?;
                if result.unknown_threads {
                    diagnostics::unknown_threads(runner);
                }
            }
            Ok(())
        })?;
        if let Err(error) = result {
            diagnostics::failed(runner, &error, "catch-up");
        }
    }
    Ok(())
}
