//! Claim and apply one batch atomically, with sandbox, command, turn and session locks in order.

use std::collections::{BTreeSet, HashMap, HashSet};

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_receipt_projection::ProjectionTurn;
use mkc_store_interface::agent_session_events::TurnEndState;
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::store::Queries;
use runner_receiver::StoredReceipt;
use uuid::Uuid;

use crate::agent_turns::lifecycle;
use crate::error::{ApiErrorResultExt, Result};

use super::{Effect, EndEvent, Owner, mapping};

const BATCH_LIMIT: i64 = 128;

pub(in super::super) struct Batch {
    pub(in super::super) sandbox: Uuid,
    pub(in super::super) unknown_threads: bool,
    pub(in super::super) wake_dispatch: bool,
}

pub(in super::super) fn batch(
    queries: &mut dyn Queries,
    runner: &[u8],
    now: DateTime<Utc>,
) -> Result<Option<Batch>> {
    let Some(cursor) = queries.claim_runner_receipt_cursor(runner)? else {
        return Ok(None);
    };
    let receipts = queries.runner_receipts_after(runner, cursor.receipt_id, BATCH_LIMIT)?;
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
    let sessions: HashSet<_> = queries
        .agent_branch_session_ids(cursor.branch_id)?
        .into_iter()
        .collect();
    let children = queries.runner_child_threads(runner)?;
    let projection = mapping::map(receipts, &sessions, &children, now);
    let locks = Locks::for_batch(&projection.effects);
    queries.delete_projected_runner_commands(cursor.sandbox_id, &locks.ended, &locks.refused)?;
    let turns = queries.lock_agent_projection_turns(
        cursor.sandbox_id,
        &locks.turns.into_iter().collect::<Vec<_>>(),
    )?;
    let owners: BTreeSet<_> = turns
        .iter()
        .map(|turn| turn.session_id)
        .filter(|session| sessions.contains(session))
        .collect();
    let mut locked_sessions = HashSet::new();
    for owner in owners {
        if queries
            .lock_agent_session(cursor.project_id, owner, now)?
            .is_some()
        {
            locked_sessions.insert(owner);
        }
    }
    let mut writes = Writes {
        turns: turns
            .into_iter()
            .filter(|turn| locked_sessions.contains(&turn.session_id))
            .map(|turn| (turn.id, turn))
            .collect(),
        children: children
            .into_iter()
            .map(|child| (child.stream_id, child.thread_id))
            .collect(),
        messages: Vec::new(),
        commits: None,
        ended: false,
    };
    for effect in projection.effects {
        writes.apply(queries, runner, effect)?;
    }
    let wake_dispatch = writes.write_messages(queries)?;
    if let Some(commits) = writes.commits {
        queries.set_agent_branch_commits(cursor.branch_id, cursor.sandbox_id, commits)?;
    }
    queries.advance_runner_receipt_cursor(runner, last)?;
    Ok(Some(Batch {
        sandbox: cursor.sandbox_id,
        unknown_threads: projection.unknown_threads,
        wake_dispatch,
    }))
}

#[derive(Default)]
struct Locks {
    ended: Vec<String>,
    refused: Vec<String>,
    turns: BTreeSet<Uuid>,
}

impl Locks {
    fn for_batch(effects: &[Effect]) -> Self {
        let mut locks = Self::default();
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
            locks.turns.insert(turn);
        }
        locks
    }
}

enum MessageWrite {
    Unused {
        owner: Owner,
        consumed: Vec<Uuid>,
        dropped_at: Option<DateTime<Utc>>,
    },
    Refused {
        owner: Owner,
        message: Uuid,
    },
}

struct Writes {
    turns: HashMap<Uuid, ProjectionTurn>,
    children: HashSet<(String, String)>,
    messages: Vec<MessageWrite>,
    commits: Option<i64>,
    ended: bool,
}

impl Writes {
    fn open(&self, owner: Owner) -> bool {
        self.turns
            .get(&owner.turn)
            .is_some_and(|row| row.session_id == owner.session && !row.ended)
    }

    fn apply(&mut self, queries: &mut dyn Queries, runner: &[u8], effect: Effect) -> Result<()> {
        match effect {
            Effect::Log(log) if self.open(log.owner) => {
                queries.append_agent_session_event(log.owner.session, log.at, &log.kind)?;
            }
            Effect::Child {
                owner,
                at,
                child,
                event,
            } if self.open(owner) => {
                queries.insert_runner_child_thread(runner, &child)?;
                self.children.insert((child.stream_id, child.thread_id));
                queries.append_agent_session_event(
                    owner.session,
                    at,
                    &SessionEventKind::Subagent(event),
                )?;
            }
            Effect::End(end) => self.end(queries, end)?,
            Effect::WaitAgain { message, turn, .. } => {
                if let Some(row) = self.turns.get(&turn) {
                    let owner = Owner {
                        session: row.session_id,
                        turn,
                    };
                    self.messages.push(MessageWrite::Refused { owner, message });
                }
            }
            Effect::Commits(count) => self.commits = Some(count),
            _ => {}
        }
        Ok(())
    }

    fn end(&mut self, queries: &mut dyn Queries, end: EndEvent) -> Result<()> {
        let Some(row) = self.turns.get_mut(&end.owner.turn) else {
            return Ok(());
        };
        if row.session_id != end.owner.session {
            return Ok(());
        }
        if let Some(thread) = &end.event.thread {
            if self.children.contains(&(end.stream, thread.clone())) {
                queries.append_agent_session_event(
                    end.owner.session,
                    end.at,
                    &SessionEventKind::TurnEnd(end.event),
                )?;
            }
            return Ok(());
        }
        let dropped_at = (end.event.state != TurnEndState::Finished).then_some(end.at);
        if !row.ended && lifecycle::end_with(queries, end.owner.turn, end.at, |_| end.event)? {
            row.ended = true;
            self.ended = true;
            self.messages.push(MessageWrite::Unused {
                owner: end.owner,
                consumed: end.consumed,
                dropped_at,
            });
        }
        Ok(())
    }

    fn write_messages(&self, queries: &mut dyn Queries) -> Result<bool> {
        let mut wake = self.ended;
        for write in &self.messages {
            match write {
                MessageWrite::Unused {
                    owner,
                    consumed,
                    dropped_at,
                } => {
                    queries.release_unused_agent_messages(
                        owner.session,
                        owner.turn,
                        consumed,
                        *dropped_at,
                    )?;
                }
                MessageWrite::Refused { owner, message } => {
                    wake |=
                        queries.wait_again_agent_message(owner.session, *message, owner.turn)?;
                }
            }
        }
        Ok(wake)
    }
}
