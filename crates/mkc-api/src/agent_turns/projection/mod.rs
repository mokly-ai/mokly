//! Map and project durable runner receipts to session logs.

use chrono::{DateTime, Utc};
use mkc_store_interface::agent_receipt_projection::RunnerChildThread;
use mkc_store_interface::agent_session_events::{SubagentEvent, TurnEndEvent};
use mkc_store_interface::agent_sessions::SessionEventKind;
use uuid::Uuid;

pub(super) mod apply;
pub(super) mod catch_up;
pub(super) mod diagnostics;
pub(crate) mod display;
mod end;
mod events;
mod mapping;
mod writes;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Owner {
    session: Uuid,
    turn: Uuid,
}

#[derive(Debug, PartialEq, Eq)]
struct LogEvent {
    owner: Owner,
    at: DateTime<Utc>,
    kind: SessionEventKind,
}

#[derive(Debug, PartialEq, Eq)]
struct EndEvent {
    owner: Owner,
    receipt_id: i64,
    at: DateTime<Utc>,
    stream: String,
    event: TurnEndEvent,
    consumed: Vec<Uuid>,
}

#[derive(Debug, PartialEq, Eq)]
enum Effect {
    Log(LogEvent),
    Child {
        owner: Owner,
        at: DateTime<Utc>,
        child: RunnerChildThread,
        event: SubagentEvent,
    },
    End(EndEvent),
    WaitAgain {
        command: String,
        message: Uuid,
        turn: Uuid,
    },
    Commits(i64),
}

#[derive(Debug, Default, PartialEq, Eq)]
struct Projection {
    effects: Vec<Effect>,
    unknown_threads: bool,
}
