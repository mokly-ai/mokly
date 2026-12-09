//! Independent command sends, queue order and the note dependency.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::mem;
use std::pin::pin;
use std::sync::{Arc, Mutex};
use std::task::Poll;

use futures_util::poll;
use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::ids::NoticeId;
use runner_protocol::turns::{MessageCommand, Notice, NoticeCommand};
use tokio::sync::{oneshot, watch};
use unimock::{MockFn, Unimock, matching};

use super::super::commands::TurnRunnerCommand;
use super::super::fixtures::{SANDBOX, control, row, turn, user_message};
use super::super::queue::CommandQueueMock;
use super::super::seal::CommandSealMock;
use super::super::sender::RunnerSenderMock;
use super::CommandPump;

struct Fixture {
    pump: CommandPump,
    waiting: Arc<Mutex<Vec<QueuedRunnerCommand>>>,
    sends: Arc<Mutex<Vec<String>>>,
}

impl Fixture {
    fn new(blocked: &'static str, release: oneshot::Receiver<()>) -> Self {
        let waiting = Arc::new(Mutex::<Vec<QueuedRunnerCommand>>::default());
        let queue = Arc::new(Unimock::new(
            CommandQueueMock::waiting
                .each_call(matching!(&SANDBOX))
                .answers_arc({
                    let waiting = waiting.clone();
                    Arc::new(move |_, _| Ok(waiting.lock().unwrap().clone()))
                }),
        ));
        let seal = Arc::new(Unimock::new(
            CommandSealMock::open
                .each_call(matching!(_))
                .answers(&|_, row| Some(open(row))),
        ));
        let sends = Arc::new(Mutex::new(Vec::new()));
        let release = Mutex::new(Some(release));
        let sender = Arc::new(Unimock::new(
            RunnerSenderMock::send.each_call(matching!(_)).answers_arc({
                let sends = sends.clone();
                Arc::new(move |_, command| {
                    let Command::Builtin(command) = command else {
                        panic!("expected a built-in command");
                    };
                    let command = TurnRunnerCommand::from_builtin(command).unwrap();
                    let id = command.command_id().as_str();
                    sends.lock().unwrap().push(id.to_owned());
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
                })
            }),
        ));
        Self {
            pump: CommandPump {
                sandbox: SANDBOX,
                queue,
                seal,
                sender,
            },
            waiting,
            sends,
        }
    }

    fn extend_queue(&self, commands: impl IntoIterator<Item = QueuedRunnerCommand>) {
        self.waiting.lock().unwrap().extend(commands);
    }

    fn take_sends(&self) -> Vec<String> {
        mem::take(&mut *self.sends.lock().unwrap())
    }
}

fn open(row: &QueuedRunnerCommand) -> Command {
    let control = control(&row.command_id, &row.turn_id);
    let kind = row.command_id.split_once('-').unwrap().0;
    Command::Builtin(match kind {
        "turn" => {
            let mut turn = turn();
            turn.command_id = control.command_id;
            turn.thread_id = control.thread_id;
            turn.turn_id = control.turn_id;
            BuiltinCommand::Turn(Box::new(turn))
        }
        "message" => BuiltinCommand::Message(MessageCommand {
            command_id: control.command_id,
            thread_id: control.thread_id,
            turn_id: control.turn_id,
            message: user_message(),
            attachments: None,
        }),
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
        _ => panic!("unrecognized test command"),
    })
}

fn assert_open_lanes(sends: &[String]) {
    for (kind, expected) in [
        ("message-", ["message-z", "message-a"]),
        ("stop-", ["stop-z", "stop-a"]),
    ] {
        let lane: Vec<_> = sends.iter().filter(|id| id.starts_with(kind)).collect();
        assert_eq!(lane, expected, "{kind} commands while the note waits");
    }
}

#[tokio::test]
async fn a_waiting_note_does_not_block_later_stops_or_messages() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("note-z", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([row(10, "note-z")]);
    {
        let mut run = pin!(fixture.pump.run(wake.subscribe()));
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(fixture.take_sends(), ["note-z"]);

        fixture.extend_queue([
            row(11, "note-a"),
            row(12, "message-z"),
            row(13, "stop-z"),
            row(14, "stop-a"),
            row(15, "message-a"),
        ]);
        wake.send_replace(());
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        let sends = fixture.take_sends();
        assert_open_lanes(&sends);
        assert_eq!(sends.len(), 4, "the later note must still wait");
        release.send(()).unwrap();
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(fixture.take_sends(), ["note-a"]);
    }

    assert_eq!(
        poll!(pin!(fixture.pump.run(wake.subscribe()))),
        Poll::Pending
    );
    let sends = fixture.take_sends();
    assert_open_lanes(&sends);
    let notes: Vec<_> = sends.iter().filter(|id| id.starts_with("note-")).collect();
    assert_eq!(notes, ["note-z", "note-a"], "notes in the new channel");
    assert_eq!(sends.len(), 6, "all waiting rows replay in the new channel");
}

#[tokio::test]
async fn a_waiting_message_does_not_block_a_later_stop() {
    let (_release, held) = oneshot::channel();
    let fixture = Fixture::new("message-first", held);
    let wake = watch::Sender::new(());
    fixture.extend_queue([row(10, "message-first")]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(fixture.take_sends(), ["message-first"]);

    fixture.extend_queue([row(11, "message-next"), row(12, "stop-turn")]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["stop-turn"],
        "Stop must reach the sender while the first message waits"
    );
}

#[tokio::test]
async fn a_note_waits_for_its_turn_and_sends_after_the_turn_goes_out() {
    let (release, held) = oneshot::channel();
    let fixture = Fixture::new("turn-second", held);
    let wake = watch::Sender::new(());
    let mut unrelated = row(12, "note-other");
    unrelated.turn_id = "turn-other".into();
    fixture.extend_queue([
        row(10, "turn-first"),
        row(11, "turn-second"),
        unrelated,
        row(13, "note-turn"),
        row(14, "stop-turn"),
    ]);
    let mut run = pin!(fixture.pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    let mut before_release = fixture.take_sends();
    before_release.sort();
    assert_eq!(
        before_release,
        ["note-other", "stop-turn", "turn-first", "turn-second"],
        "only the note for the pending turn must wait"
    );

    release.send(()).unwrap();
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(
        fixture.take_sends(),
        ["note-turn"],
        "turn completion must wake its note without a new queue write"
    );
}
