//! Write the effects of a receipt batch under its turn and session locks.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_receipt_projection::ProjectionTurn;
use mkc_store_interface::agent_session_events::TurnEndState;
use mkc_store_interface::agent_session_messages::UnconsumedMessages;
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::agent_turns::lifecycle;

use super::{Effect, EndEvent, Owner};

enum MessageWrite {
    Unused {
        owner: Owner,
        consumed: Vec<Uuid>,
        state: TurnEndState,
    },
    Refused {
        owner: Owner,
        message: Uuid,
    },
}

pub(super) struct Writes {
    turns: HashMap<Uuid, ProjectionTurn>,
    children: HashSet<(String, String)>,
    messages: Vec<MessageWrite>,
    pub(super) commits: Option<i64>,
    ended: bool,
}

impl Writes {
    pub(super) fn new(
        turns: impl Iterator<Item = ProjectionTurn>,
        children: HashSet<(String, String)>,
    ) -> Self {
        Self {
            turns: turns.map(|turn| (turn.id, turn)).collect(),
            children,
            messages: Vec::new(),
            commits: None,
            ended: false,
        }
    }

    fn open(&self, owner: Owner) -> bool {
        self.turns
            .get(&owner.turn)
            .is_some_and(|row| row.session_id == owner.session && !row.ended)
    }

    pub(super) fn apply(
        &mut self,
        queries: &mut dyn Queries,
        runner: &[u8],
        effect: Effect,
    ) -> Result<()> {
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
            Effect::End(end) => self.end(queries, runner, end)?,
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

    fn end(&mut self, queries: &mut dyn Queries, runner: &[u8], end: EndEvent) -> Result<()> {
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
        let state = end.event.state;
        if !row.ended && lifecycle::end_with(queries, end.owner.turn, end.at, |_| end.event)? {
            queries.record_agent_turn_end_receipt(end.owner.turn, runner, end.receipt_id)?;
            row.ended = true;
            self.ended = true;
            self.messages.push(MessageWrite::Unused {
                owner: end.owner,
                consumed: end.consumed,
                state,
            });
        }
        Ok(())
    }

    pub(super) fn write_messages(
        &self,
        queries: &mut dyn Queries,
        at: DateTime<Utc>,
    ) -> Result<bool> {
        let mut wake = self.ended;
        for write in &self.messages {
            match write {
                MessageWrite::Unused {
                    owner,
                    consumed,
                    state,
                } => {
                    queries.settle_agent_turn_messages(
                        owner.session,
                        owner.turn,
                        UnconsumedMessages::Ended {
                            consumed,
                            state: *state,
                        },
                        at,
                    )?;
                }
                MessageWrite::Refused { owner, message } => {
                    wake |= queries.settle_agent_turn_messages(
                        owner.session,
                        owner.turn,
                        UnconsumedMessages::Refused(*message),
                        at,
                    )? > 0;
                }
            }
        }
        Ok(wake)
    }
}
