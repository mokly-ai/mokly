//! The turn records and Stop command IDs kept by the runner double.

use std::collections::hash_map::Entry;
use std::collections::{HashMap, HashSet};

use runner_protocol::ids::{CommandId, MessageId, ThreadId, TurnId};
use runner_protocol::turn_events::{TurnCompleted, TurnContext, TurnEndState, TurnStarted};
use runner_protocol::turns::{TurnCommand, TurnControl};
use runner_protocol::wire::Count;
use serde_json::json;

use super::runner_journal::event_time;

/// The runner's turn records across connections.
#[derive(Default)]
pub(super) struct Turns {
    turns: HashMap<TurnId, TurnRecord>,
    handled_stops: HashSet<CommandId>,
}

struct TurnRecord {
    context: TurnContext,
    user_message_id: MessageId,
    state: State,
}

#[derive(PartialEq, Eq)]
enum State {
    Running,
    Stopping,
    Ended,
}

impl Turns {
    /// Start a previously unseen turn and record it before emitting its start.
    pub(super) fn start(&mut self, command: &TurnCommand) -> Option<TurnStarted> {
        let Entry::Vacant(entry) = self.turns.entry(command.turn_id.clone()) else {
            return None;
        };
        let context = TurnContext {
            thread_id: command.thread_id.clone(),
            turn_id: command.turn_id.clone(),
        };
        entry.insert(TurnRecord {
            context: context.clone(),
            user_message_id: command.message.id.clone(),
            state: State::Running,
        });
        Some(TurnStarted {
            turn: context,
            choice: command.choice.clone(),
            message_ids: vec![command.message.id.clone()],
            started_at: event_time(),
        })
    }

    /// Get the recorded context for a turn.
    pub(super) fn context(&self, turn: &TurnId) -> &TurnContext {
        &self.turns.get(turn).unwrap().context
    }

    /// Signal a running turn or recognize a Stop command already handled.
    pub(super) fn signal_stop(&mut self, stop: &TurnControl) -> bool {
        if self.handled_stops.contains(&stop.command_id) {
            return true;
        }
        let Some(record) = self.turns.get_mut(&stop.turn_id) else {
            return false;
        };
        if record.context.thread_id != stop.thread_id || record.state == State::Ended {
            return false;
        }
        record.state = State::Stopping;
        self.handled_stops.insert(stop.command_id.clone());
        true
    }

    /// Finish a signalled turn once, when its process exits.
    pub(super) fn finish_stopped(&mut self, turn: &TurnId) -> Option<TurnCompleted> {
        let record = self.turns.get_mut(turn)?;
        if record.state != State::Stopping {
            return None;
        }
        Some(finish(record, TurnEndState::Stopped))
    }

    /// Finish a running turn and retain its consumed message.
    pub(super) fn finish_running(&mut self, turn: &TurnId) -> TurnCompleted {
        let record = self.turns.get_mut(turn).unwrap();
        assert!(record.state == State::Running);
        finish(record, TurnEndState::Finished)
    }

    /// Whether a steering command can reach this turn.
    pub(super) fn is_running(&self, thread: &ThreadId, turn: &TurnId) -> bool {
        self.turns.get(turn).is_some_and(|record| {
            &record.context.thread_id == thread && record.state == State::Running
        })
    }
}

fn finish(record: &mut TurnRecord, state: TurnEndState) -> TurnCompleted {
    record.state = State::Ended;
    TurnCompleted {
        turn: record.context.clone(),
        state,
        duration_ms: Count::ZERO,
        files: Vec::new(),
        omitted_file_count: Count::ZERO,
        user_message_ids: vec![record.user_message_id.clone()],
        files_unavailable: None,
        end_reason: None,
    }
}

/// Make the first command of the fixture's turn.
pub(super) fn turn_command() -> TurnCommand {
    serde_json::from_value(json!({
        "commandId": "start-turn",
        "threadId": "restart-thread",
        "turnId": "restart-turn",
        "choice": {"agent": "claude", "model": "fixture", "effort": "low", "fast": false},
        "message": {"id": "user-message", "text": "Preview the edit"},
        "credential": {
            "gatewayUrl": "https://gateway.example/",
            "token": "fixture-turn-token",
            "loginKind": "api-key"
        }
    }))
    .unwrap()
}
