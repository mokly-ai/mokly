//! Queue and sender doubles for tests that hold one send pending.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::sync::{Arc, Mutex};
use std::{future, mem, str};

use futures_util::future::BoxFuture;
use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::ids::{NoticeId, RequestId, ThreadId};
use runner_protocol::secrets::SecretDeny;
use runner_protocol::turns::{MessageCommand, Notice, NoticeCommand, TurnControl};
use runner_receiver::Error;
use tokio::sync::oneshot;
use unimock::{MockFn, Unimock, matching};

use super::super::commands::TurnRunnerCommand;
use super::super::fixtures::{SANDBOX, control, row, turn, user_message};
use super::super::queue::CommandQueueMock;
use super::super::seal::CommandSealMock;
use super::super::sender::{RunnerSender, RunnerSenderMock};
use super::CommandPump;

/// A pump with a mutable queue and a sender that records each attempt.
pub(super) struct Fixture {
    /// The pump under test.
    pub(super) pump: CommandPump,
    waiting: Arc<Mutex<Vec<QueuedRunnerCommand>>>,
    sends: Sends,
}

impl Fixture {
    /// Hold the first send of the given command until the test releases it.
    pub(super) fn new(blocked: &'static str, release: oneshot::Receiver<()>) -> Self {
        let waiting = Arc::new(Mutex::<Vec<QueuedRunnerCommand>>::default());
        let queue = live_queue(waiting.clone());
        let sends = Sends::default();
        let release = Mutex::new(Some(release));
        let sender = sends.on_send(move |id| {
            let release = if id == blocked {
                release.lock().unwrap().take()
            } else {
                None
            };
            Box::pin(async move {
                if let Some(release) = release {
                    release.await.unwrap();
                }
                Ok(())
            })
        });
        Self {
            pump: CommandPump {
                sandbox: SANDBOX,
                queue,
                seal: seal(open),
                sender,
            },
            waiting,
            sends,
        }
    }

    /// Add rows that the pump can see on its next read.
    pub(super) fn extend_queue(&self, commands: impl IntoIterator<Item = QueuedRunnerCommand>) {
        self.waiting.lock().unwrap().extend(commands);
    }

    /// Take the command IDs recorded since the last call.
    pub(super) fn take_sends(&self) -> Vec<String> {
        self.sends.take()
    }
}

/// Carry the thread ID in the bytes that the seal double opens.
pub(super) fn thread_row(
    id: i64,
    command_id: &str,
    thread: &str,
    turn: &str,
) -> QueuedRunnerCommand {
    let mut row = row(id, command_id);
    row.sealed = thread.as_bytes().to_vec();
    row.turn_id = turn.to_owned();
    row
}

fn open(row: &QueuedRunnerCommand) -> Command {
    let mut control = control(&row.command_id, &row.turn_id);
    if !row.sealed.is_empty() {
        control.thread_id = ThreadId::new(str::from_utf8(&row.sealed).unwrap()).unwrap();
    }
    let kind = row.command_id.split_once('-').unwrap().0;
    Command::Builtin(match kind {
        "turn" => {
            let mut turn = turn();
            turn.command_id = control.command_id;
            turn.thread_id = control.thread_id;
            turn.turn_id = control.turn_id;
            BuiltinCommand::Turn(Box::new(turn))
        }
        "message" => message(control),
        "note" => BuiltinCommand::Notice(NoticeCommand {
            command_id: control.command_id,
            thread_id: control.thread_id,
            turn_id: control.turn_id,
            notices: vec![Notice {
                id: NoticeId::new(&row.command_id).unwrap(),
                text: "Check the preview".into(),
            }],
        }),
        "stop" => BuiltinCommand::Stop(control),
        "deny" => BuiltinCommand::SecretDeny(SecretDeny {
            command_id: control.command_id,
            request_id: RequestId::new("request-2").unwrap(),
            message: None,
        }),
        _ => panic!("unrecognized test command"),
    })
}

fn message(control: TurnControl) -> BuiltinCommand {
    BuiltinCommand::Message(MessageCommand {
        command_id: control.command_id,
        thread_id: control.thread_id,
        turn_id: control.turn_id,
        message: user_message(),
        attachments: None,
    })
}

/// Command IDs recorded by a mock sender.
#[derive(Default)]
pub(super) struct Sends(Arc<Mutex<Vec<String>>>);

impl Sends {
    /// Record each command and return its result at once.
    pub(super) fn recording(
        &self,
        answer: impl Fn(&str) -> Result<(), Error> + Send + Sync + 'static,
    ) -> Arc<dyn RunnerSender> {
        self.on_send(move |id| Box::pin(future::ready(answer(id))))
    }

    fn on_send(
        &self,
        answer: impl Fn(&str) -> BoxFuture<'static, Result<(), Error>> + Send + Sync + 'static,
    ) -> Arc<dyn RunnerSender> {
        let calls = self.0.clone();
        Arc::new(Unimock::new(
            RunnerSenderMock::send
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, command| {
                    let Command::Builtin(command) = command else {
                        panic!("expected a built-in command");
                    };
                    let id = match command {
                        BuiltinCommand::SecretDeny(deny) => deny.command_id,
                        command => TurnRunnerCommand::from_builtin(command)
                            .unwrap()
                            .command_id()
                            .clone(),
                    };
                    calls.lock().unwrap().push(id.as_str().to_owned());
                    answer(id.as_str())
                })),
        ))
    }

    /// Take all the command IDs recorded since the last call.
    pub(super) fn take(&self) -> Vec<String> {
        mem::take(&mut *self.0.lock().unwrap())
    }
}

/// Open a row as a Stop.
pub(super) fn open_stop(row: &QueuedRunnerCommand) -> Command {
    Command::Builtin(BuiltinCommand::Stop(control(&row.command_id, &row.turn_id)))
}

/// Open a row as an ordinary message.
pub(super) fn open_message(row: &QueuedRunnerCommand) -> Command {
    Command::Builtin(message(control(&row.command_id, &row.turn_id)))
}

/// Mock the seal opening rows as the selected command type.
pub(super) fn seal(open: fn(&QueuedRunnerCommand) -> Command) -> Arc<Unimock> {
    Arc::new(Unimock::new(
        CommandSealMock::open
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, row| Some(open(row)))),
    ))
}

/// Return the current waiting rows on each queue read.
pub(super) fn live_queue(waiting: Arc<Mutex<Vec<QueuedRunnerCommand>>>) -> Arc<Unimock> {
    Arc::new(Unimock::new(
        CommandQueueMock::waiting
            .each_call(matching!(&SANDBOX))
            .answers_arc(Arc::new(move |_, _| Ok(waiting.lock().unwrap().clone()))),
    ))
}
