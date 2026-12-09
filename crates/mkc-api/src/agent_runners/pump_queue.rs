//! One queue snapshot and the send state that successive snapshots share.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_protocol::command_budget::CommandClass;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::ids::TurnId;

use super::seal::CommandSeal;

/// A sequence of sends that can wait independently of other sends.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Lane {
    /// Commands that use the ordinary allowance.
    Ordinary,
    /// Commands that use the note allowance.
    Note,
    /// Stops and commands that need no ordinary or note slot.
    Stop,
}

/// The lane and the turn dependency of a decoded command.
pub(super) enum Route {
    /// A command that starts the named turn.
    Turn(TurnId),
    /// An ordinary command that does not start a turn.
    Ordinary,
    /// A note, which can wait for the start of its turn.
    Note(Option<TurnId>),
    /// A Stop or a command that spends no slot.
    Stop,
}

impl Route {
    fn from_command(command: &Command) -> Self {
        if matches!(command, Command::Builtin(BuiltinCommand::Stop(_))) {
            return Self::Stop;
        }
        match command.budget_class() {
            Some(CommandClass::Notice) => Self::Note(match command {
                Command::Builtin(BuiltinCommand::Notice(note)) => Some(note.turn_id.clone()),
                _ => None,
            }),
            Some(CommandClass::Ordinary) => match command {
                Command::Builtin(BuiltinCommand::Turn(turn)) => Self::Turn(turn.turn_id.clone()),
                _ => Self::Ordinary,
            },
            None => Self::Stop,
        }
    }

    /// Return the send lane for this command.
    pub(super) fn lane(&self) -> Lane {
        match self {
            Self::Turn(_) | Self::Ordinary => Lane::Ordinary,
            Self::Note(_) => Lane::Note,
            Self::Stop => Lane::Stop,
        }
    }
}

/// A row and its disposition on the current channel.
pub(super) struct WaitingCommand {
    /// The stored row, kept sealed until the lane is ready to send.
    pub(super) row: QueuedRunnerCommand,
    route: Option<Route>,
    sent: AtomicBool,
}

impl WaitingCommand {
    /// Return the route if this channel still needs to send the command.
    pub(super) fn pending_route(&self) -> Option<&Route> {
        if self.sent.load(Ordering::Relaxed) {
            None
        } else {
            self.route.as_ref()
        }
    }

    /// Record that the lane settled this row.
    pub(super) fn finish(&self) {
        self.sent.store(true, Ordering::Relaxed);
    }
}

/// The last successful queue read, in row order.
#[derive(Default)]
pub(super) struct WaitingQueue(Vec<Arc<WaitingCommand>>);

impl WaitingQueue {
    /// Use the new rows and keep the disposition of rows that still wait.
    pub(super) fn refresh(&self, rows: Vec<QueuedRunnerCommand>, seal: &dyn CommandSeal) -> Self {
        Self(
            rows.into_iter()
                .map(
                    |row| match self.0.binary_search_by_key(&row.id, |entry| entry.row.id) {
                        Ok(index) => self.0[index].clone(),
                        Err(_) => {
                            let route = open(&row, seal).as_ref().map(Route::from_command);
                            Arc::new(WaitingCommand {
                                row,
                                route,
                                sent: AtomicBool::new(false),
                            })
                        }
                    },
                )
                .collect(),
        )
    }

    /// Iterate over the queued rows in ID order.
    pub(super) fn rows(&self) -> impl Iterator<Item = &WaitingCommand> {
        self.0.iter().map(Arc::as_ref)
    }
}

/// Open a row with a warning that includes only its identifiers on failure.
pub(super) fn open(row: &QueuedRunnerCommand, seal: &dyn CommandSeal) -> Option<Command> {
    let command = seal.open(row);
    if command.is_none() {
        tracing::warn!(sandbox_id = %row.sandbox_id, row_id = row.id, "cannot open runner command");
    }
    command
}
