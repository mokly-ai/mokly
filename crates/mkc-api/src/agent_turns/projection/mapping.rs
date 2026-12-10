//! Pure mapping of a batch in receipt order, including child announcements in the batch.

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_receipt_projection::RunnerChildThread;
use mkc_store_interface::agent_session_events::SubagentEvent;
use runner_protocol::events::{BuiltinEvent, RunnerWarning};
use runner_protocol::files::reports::SnapshotReport;
use runner_protocol::ids::{ThreadId, TurnId};
use runner_protocol::turn_events::ThreadStarted;
use runner_receiver::{EventDelivery, StoredEvent, StoredReceipt};
use uuid::Uuid;

use super::{Effect, EndEvent, LogEvent, Owner, Projection, end, events};

pub(super) fn map(
    receipts: Vec<(i64, StoredReceipt)>,
    sessions: &HashSet<Uuid>,
    known_children: &[RunnerChildThread],
    now: DateTime<Utc>,
) -> Projection {
    let mut mapper = Mapper {
        sessions,
        children: HashMap::new(),
        unknown_threads: false,
    };
    for child in known_children
        .iter()
        .filter(|child| sessions.contains(&child.session_id))
    {
        mapper.remember(child);
    }
    let mut effects = Vec::new();
    let mut adjacent_stream = None;
    for (receipt_id, receipt) in receipts {
        let Some(delivery) = receipt.delivery else {
            continue;
        };
        let Some(effect) = mapper.delivery(receipt_id, receipt.stream_id.as_str(), delivery, now)
        else {
            adjacent_stream = None;
            continue;
        };
        if adjacent_stream.as_ref() == Some(&receipt.stream_id)
            && let (Some(Effect::Log(previous)), Effect::Log(next)) = (effects.last_mut(), &effect)
            && events::merge(previous, next)
        {
            continue;
        }
        effects.push(effect);
        adjacent_stream = Some(receipt.stream_id);
    }
    Projection {
        effects,
        unknown_threads: mapper.unknown_threads,
    }
}

struct Mapper<'a> {
    sessions: &'a HashSet<Uuid>,
    children: HashMap<String, HashMap<String, Owner>>,
    unknown_threads: bool,
}

impl Mapper<'_> {
    fn remember(&mut self, child: &RunnerChildThread) {
        self.children
            .entry(child.stream_id.clone())
            .or_default()
            .insert(
                child.thread_id.clone(),
                Owner {
                    session: child.session_id,
                    turn: child.session_turn_id,
                },
            );
    }

    fn target(
        &mut self,
        stream: &str,
        thread: &ThreadId,
        turn: &TurnId,
    ) -> Option<(Owner, Option<String>)> {
        if let Some(owner) = self
            .children
            .get(stream)
            .and_then(|threads| threads.get(thread.as_str()))
        {
            return Some((*owner, Some(thread.as_str().to_owned())));
        }
        if let Ok(session) = Uuid::parse_str(thread.as_str())
            && self.sessions.contains(&session)
            && let Ok(turn) = Uuid::parse_str(turn.as_str())
        {
            return Some((Owner { session, turn }, None));
        }
        self.unknown_threads = true;
        None
    }

    fn delivery(
        &mut self,
        receipt_id: i64,
        stream: &str,
        delivery: EventDelivery,
        at: DateTime<Utc>,
    ) -> Option<Effect> {
        if let Some(turn) = delivery.ended_turn {
            let (owner, thread) = self.target(stream, &turn.thread_id, &turn.turn_id)?;
            let (event, consumed) = end::payload(&turn, thread, delivery.event)?;
            return Some(Effect::End(EndEvent {
                owner,
                receipt_id,
                at,
                stream: stream.to_owned(),
                event,
                consumed: consumed
                    .iter()
                    .filter_map(|id| Uuid::parse_str(id.as_str()).ok())
                    .collect(),
            }));
        }
        let StoredEvent::Builtin(event) = delivery.event else {
            return None;
        };
        match event.event {
            BuiltinEvent::AssistantDelta(delta) => {
                let (owner, thread) =
                    self.target(stream, &delta.turn.thread_id, &delta.turn.turn_id)?;
                Some(Effect::Log(LogEvent {
                    owner,
                    at,
                    kind: events::text(delta, thread),
                }))
            }
            BuiltinEvent::AssistantCompleted(reply) => {
                let (owner, thread) =
                    self.target(stream, &reply.turn.thread_id, &reply.turn.turn_id)?;
                Some(Effect::Log(LogEvent {
                    owner,
                    at,
                    kind: events::reply(reply, thread),
                }))
            }
            BuiltinEvent::ToolUpdated(update) => {
                let (owner, thread) =
                    self.target(stream, &update.turn.thread_id, &update.turn.turn_id)?;
                Some(Effect::Log(LogEvent {
                    owner,
                    at,
                    kind: events::tool(update, thread),
                }))
            }
            BuiltinEvent::ThreadStarted(child) => self.child(stream, child, at),
            BuiltinEvent::RunnerWarning(warning) => refused_message(warning),
            BuiltinEvent::FileSnapshot(snapshot) => match snapshot.report {
                SnapshotReport::Changes(changes) => {
                    Some(Effect::Commits(changes.unpushed_commits.get() as i64))
                }
                SnapshotReport::Tree(_) => None,
            },
            _ => None,
        }
    }

    fn child(&mut self, stream: &str, started: ThreadStarted, at: DateTime<Utc>) -> Option<Effect> {
        let (owner, parent_thread) =
            self.target(stream, &started.parent_thread_id, &started.parent_turn_id)?;
        let child = RunnerChildThread {
            stream_id: stream.to_owned(),
            thread_id: started.thread_id.as_str().to_owned(),
            parent_thread: started.parent_thread_id.as_str().to_owned(),
            session_id: owner.session,
            session_turn_id: owner.turn,
        };
        self.remember(&child);
        let event = SubagentEvent {
            turn_id: started.parent_turn_id.as_str().to_owned(),
            thread: child.thread_id.clone(),
            parent_thread,
            description: started.description,
        };
        Some(Effect::Child {
            owner,
            at,
            child,
            event,
        })
    }
}

fn refused_message(warning: RunnerWarning) -> Option<Effect> {
    if warning.diagnostic.code.as_str() != "turn_not_running" {
        return None;
    }
    let command = warning.command_id?;
    let (message, suffix) = command
        .as_str()
        .strip_prefix("message-")?
        .split_at_checked(36)?;
    let turn = suffix.strip_prefix('-')?;
    if turn.len() != 36 {
        return None;
    }
    Some(Effect::WaitAgain {
        command: command.as_str().to_owned(),
        message: Uuid::parse_str(message).ok()?,
        turn: Uuid::parse_str(turn).ok()?,
    })
}

#[cfg(test)]
#[path = "_tests_/mapping_end_tests.rs"]
mod end_tests;
#[cfg(test)]
#[path = "_tests_/mapping_tests.rs"]
mod tests;
