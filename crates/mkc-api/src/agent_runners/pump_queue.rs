//! Route a queue read and share each row's send state across reads.

use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_protocol::command_budget::CommandClass;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::ids::{ThreadId, TurnId};
use tokio::sync::Notify;

use super::seal::{CommandSeal, open_waiting};

/// The rows that share one sequential send loop.
#[derive(Clone, PartialEq, Eq, Hash)]
pub(super) enum QueueKey {
    /// A Stop or a command that spends no slot, keyed by row ID.
    Independent(i64),
    /// Ordinary commands for one thread, or for the runner if they have no thread.
    Ordinary(Option<ThreadId>),
    /// Notes for one thread.
    Note(ThreadId),
}

enum Route {
    Independent,
    Ordinary(Option<ThreadId>),
    Turn((ThreadId, TurnId)),
    Note((ThreadId, TurnId)),
}

impl Route {
    fn from_command(command: &Command) -> Self {
        match (command.budget_class(), command) {
            (None, _) | (_, Command::Builtin(BuiltinCommand::Stop(_))) => Self::Independent,
            (Some(CommandClass::Notice), Command::Builtin(BuiltinCommand::Notice(note))) => {
                Self::Note((note.thread_id.clone(), note.turn_id.clone()))
            }
            (_, Command::Builtin(BuiltinCommand::Turn(turn))) => {
                Self::Turn((turn.thread_id.clone(), turn.turn_id.clone()))
            }
            (_, Command::Builtin(BuiltinCommand::Message(command))) => {
                Self::Ordinary(Some(command.thread_id.clone()))
            }
            (_, Command::Builtin(BuiltinCommand::Interrupt(command))) => {
                Self::Ordinary(Some(command.thread_id.clone()))
            }
            (_, Command::Builtin(BuiltinCommand::Settings(command))) => {
                Self::Ordinary(Some(command.thread_id.clone()))
            }
            (_, Command::Builtin(BuiltinCommand::AttachmentPut(command))) => {
                Self::Ordinary(Some(command.thread_id.clone()))
            }
            _ => Self::Ordinary(None),
        }
    }

    fn key(&self, id: i64) -> QueueKey {
        match self {
            Self::Independent => QueueKey::Independent(id),
            Self::Ordinary(thread) => QueueKey::Ordinary(thread.clone()),
            Self::Turn((thread, _)) => QueueKey::Ordinary(Some(thread.clone())),
            Self::Note((thread, _)) => QueueKey::Note(thread.clone()),
        }
    }
}

/// A sealed row and its send state on this channel.
pub(super) struct WaitingCommand {
    /// The stored row.
    pub(super) row: QueuedRunnerCommand,
    route: Option<Route>,
    settled: AtomicBool,
    turn_sent: Notify,
}

impl WaitingCommand {
    fn new(row: QueuedRunnerCommand, seal: &dyn CommandSeal) -> Self {
        let route = open_waiting(&row, seal).as_ref().map(Route::from_command);
        Self {
            row,
            settled: AtomicBool::new(route.is_none()),
            route,
            turn_sent: Notify::new(),
        }
    }

    fn is_settled(&self) -> bool {
        self.settled.load(Ordering::Relaxed)
    }

    /// Record the outcome and wake the note queue if this row starts a turn.
    pub(super) fn finish(&self) {
        self.settled.store(true, Ordering::Relaxed);
        if matches!(self.route, Some(Route::Turn(_))) {
            self.turn_sent.notify_one();
        }
    }

    /// Wait for the turn row that precedes a note.
    pub(super) async fn wait_for_turn(&self) {
        if !self.is_settled() {
            self.turn_sent.notified().await;
        }
    }
}

/// A queued send with its first pending turn dependency, if any.
pub(super) struct PendingSend {
    /// The row to send.
    pub(super) command: Arc<WaitingCommand>,
    /// The earlier turn row that still waits on this channel.
    pub(super) turn: Option<Arc<WaitingCommand>>,
}

/// The position of a send queue in its most recent read.
#[derive(Default)]
pub(super) struct Cursor {
    read_revision: u64,
    offset: usize,
}

/// The last successful queue read, grouped by send queue in row order.
#[derive(Default)]
pub(super) struct WaitingQueue {
    read_revision: u64,
    /// The last relay wake included in this read.
    pub(super) wake_revision: u64,
    rows: HashMap<i64, Arc<WaitingCommand>>,
    queues: HashMap<QueueKey, Vec<Arc<WaitingCommand>>>,
    turns: HashMap<(ThreadId, TurnId), Vec<Arc<WaitingCommand>>>,
}

impl WaitingQueue {
    /// Build the queues and keep the send state of rows that still exist.
    pub(super) fn refresh(
        &self,
        rows: Vec<QueuedRunnerCommand>,
        seal: &dyn CommandSeal,
        wake_revision: u64,
    ) -> Self {
        let mut next = Self {
            read_revision: self.read_revision.wrapping_add(1),
            wake_revision,
            ..Self::default()
        };
        for row in rows {
            let command = match self.rows.get(&row.id) {
                Some(command) => command.clone(),
                None => Arc::new(WaitingCommand::new(row, seal)),
            };
            if !command.is_settled()
                && let Some(route) = &command.route
            {
                if let Route::Turn(target) = route {
                    next.turns
                        .entry(target.clone())
                        .or_default()
                        .push(command.clone());
                }
                next.queues
                    .entry(route.key(command.row.id))
                    .or_default()
                    .push(command.clone());
            }
            next.rows.insert(command.row.id, command);
        }
        next
    }

    /// Iterate over the send queues in this read.
    pub(super) fn keys(&self) -> impl Iterator<Item = &QueueKey> {
        self.queues.keys()
    }

    /// Find the first row of this queue that still needs a send.
    pub(super) fn next(&self, key: &QueueKey, cursor: &mut Cursor) -> Option<PendingSend> {
        if cursor.read_revision != self.read_revision {
            cursor.read_revision = self.read_revision;
            cursor.offset = 0;
        }
        let queue = self.queues.get(key)?;
        while let Some(command) = queue.get(cursor.offset) {
            if !command.is_settled() {
                return Some(PendingSend {
                    command: command.clone(),
                    turn: self.earlier_turn(command),
                });
            }
            cursor.offset += 1;
        }
        None
    }

    /// Check if a relay wake made this row eligible to retry or the row is gone.
    pub(super) fn retry_or_removed(&self, wake_revision: u64, id: i64) -> bool {
        self.wake_revision != wake_revision || !self.rows.contains_key(&id)
    }

    fn earlier_turn(&self, command: &WaitingCommand) -> Option<Arc<WaitingCommand>> {
        let Some(Route::Note(target)) = &command.route else {
            return None;
        };
        self.turns
            .get(target)?
            .iter()
            .take_while(|turn| turn.row.id < command.row.id)
            .find(|turn| !turn.is_settled())
            .cloned()
    }
}
