//! Prepare receipts and execute a batch under the queue, turn and session locks.

use std::collections::{BTreeSet, HashSet};

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_receipt_projection::{CursorClaim, ProjectionTurn, ReceiptCursor};
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::store::Queries;
use runner_receiver::StoredReceipt;
use uuid::Uuid;

use super::writes::Writes;
use super::{Effect, Projection, mapping};

const BATCH_LIMIT: i64 = 128;

pub(in super::super) struct Batch {
    pub(in super::super) unknown_threads: bool,
    pub(in super::super) wake_dispatch: bool,
}

pub(in super::super) fn batch(
    queries: &mut dyn Queries,
    runner: &[u8],
    now: DateTime<Utc>,
) -> Result<Option<Batch>> {
    let Some(batch) =
        PendingBatch::load(queries, runner, CursorClaim::SkipLocked, BATCH_LIMIT, now)?
    else {
        return Ok(None);
    };
    batch.delete_commands(queries)?;
    let turns =
        queries.lock_agent_projection_turns(&[batch.cursor.sandbox_id], &batch.locks.turns)?;
    let sessions = batch.lock_sessions(queries, &turns, now)?;
    Ok(Some(batch.write(queries, runner, &turns, &sessions)?))
}

pub(super) struct PendingBatch {
    cursor: ReceiptCursor,
    last: i64,
    at: DateTime<Utc>,
    sessions: HashSet<Uuid>,
    children: HashSet<(String, String)>,
    projection: Projection,
    locks: Locks,
}

impl PendingBatch {
    pub(super) fn load(
        queries: &mut dyn Queries,
        runner: &[u8],
        claim: CursorClaim,
        limit: i64,
        now: DateTime<Utc>,
    ) -> Result<Option<Self>> {
        let Some(cursor) = queries.claim_runner_receipt_cursor(runner, claim)? else {
            return Ok(None);
        };
        let receipts = queries.runner_receipts_after(runner, cursor.receipt_id, limit)?;
        let Some(last) = receipts.last().map(|last| last.id) else {
            return Ok(None);
        };
        let receipts = receipts
            .iter()
            .map(|receipt| {
                serde_json::from_str::<StoredReceipt>(&receipt.json.0)
                    .context("decode stored runner receipt")
            })
            .collect::<Result<Vec<_>>>()?;
        let sessions = queries
            .agent_branch_session_ids(cursor.branch_id)?
            .into_iter()
            .collect();
        let children = queries.runner_child_threads(runner)?;
        let projection = mapping::map(receipts, &sessions, &children, now);
        let locks = Locks::for_batch(&projection.effects);
        Ok(Some(Self {
            cursor,
            last,
            at: now,
            sessions,
            children: children
                .into_iter()
                .map(|child| (child.stream_id, child.thread_id))
                .collect(),
            projection,
            locks,
        }))
    }

    pub(super) fn turn_ids(&self) -> &[Uuid] {
        &self.locks.turns
    }

    pub(super) fn delete_commands(&self, queries: &mut dyn Queries) -> Result<()> {
        queries.delete_projected_runner_commands(
            self.cursor.sandbox_id,
            &self.locks.ended,
            &self.locks.refused,
        )
    }

    fn lock_sessions(
        &self,
        queries: &mut dyn Queries,
        turns: &[ProjectionTurn],
        now: DateTime<Utc>,
    ) -> Result<HashSet<Uuid>> {
        let owners: BTreeSet<_> = turns
            .iter()
            .map(|turn| turn.session_id)
            .filter(|session| self.sessions.contains(session))
            .collect();
        let mut locked = HashSet::new();
        for owner in owners {
            if queries
                .lock_agent_session(self.cursor.project_id, owner, now)?
                .is_some()
            {
                locked.insert(owner);
            }
        }
        Ok(locked)
    }

    pub(super) fn write(
        self,
        queries: &mut dyn Queries,
        runner: &[u8],
        turns: &[ProjectionTurn],
        locked_sessions: &HashSet<Uuid>,
    ) -> Result<Batch> {
        let mut writes = Writes::new(
            turns.iter().copied().filter(|turn| {
                locked_sessions.contains(&turn.session_id)
                    && self.sessions.contains(&turn.session_id)
            }),
            self.children,
        );
        for effect in self.projection.effects {
            writes.apply(queries, runner, effect)?;
        }
        let wake_dispatch = writes.write_messages(queries, self.at)?;
        if let Some(commits) = writes.commits {
            queries.set_agent_branch_commits(
                self.cursor.branch_id,
                self.cursor.sandbox_id,
                commits,
            )?;
        }
        queries.advance_runner_receipt_cursor(runner, self.last)?;
        Ok(Batch {
            unknown_threads: self.projection.unknown_threads,
            wake_dispatch,
        })
    }
}

#[derive(Default)]
struct Locks {
    ended: Vec<String>,
    refused: Vec<String>,
    turns: Vec<Uuid>,
}

impl Locks {
    fn for_batch(effects: &[Effect]) -> Self {
        let mut locks = Self::default();
        let mut turns = BTreeSet::new();
        for effect in effects {
            let turn = match effect {
                Effect::Log(log) => log.owner.turn,
                Effect::Child { owner, .. } => owner.turn,
                Effect::End(end) => {
                    if end.event.thread.is_none() {
                        locks.ended.push(end.owner.turn.to_string());
                    }
                    end.owner.turn
                }
                Effect::WaitAgain { command, turn, .. } => {
                    locks.refused.push(command.clone());
                    *turn
                }
                Effect::Commits(_) => continue,
            };
            turns.insert(turn);
        }
        locks.turns = turns.into_iter().collect();
        locks
    }
}
