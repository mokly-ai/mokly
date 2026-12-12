//! One runner process that keeps its journal when the machine reconnects.

use mokly_link::channel::RunnerChannel;
use runner_protocol::codec::Message;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::credentials::LoginKind;
use runner_protocol::events::{BuiltinEvent, RunnerWarning};
use runner_protocol::files::reads::{FileDiffOutcome, FileDiffReply};
use runner_protocol::handshake::{AgentOffer, Hello, PROTOCOL_VERSION, Release};
use runner_protocol::ids::{
    DiagnosticCode, MessageId, ProcessStartId, RootId, RunnerId, StreamId, TurnId,
};
use runner_protocol::replies::Reply;
use runner_protocol::stop::{StopCancel, StopCancelResult};
use runner_protocol::turn_events::{AssistantDelta, Diagnostic, TurnCompleted};
use runner_protocol::turns::{Agent, TurnCommand};
use runner_protocol::wire::{Count, True};
use runner_receiver::transport::{Transport, stdio};
use tokio::time;

use crate::machine_fixture::{GUARD, Peer, guarded};

use super::runner_journal::Journal;
use super::runner_turns::Turns;

/// The runner's identity, outbox and turn records across both links.
pub(super) struct Runner {
    /// The handshake offer shared by both channels.
    pub(super) hello: Hello,
    /// The saved outbox and emission log for this process.
    pub(super) journal: Journal,
    /// Outcome to return when a test asks this runner for a file diff.
    pub(super) diff: Option<FileDiffOutcome>,
    turns: Turns,
}

/// One wire channel and its command history.
pub(super) struct Channel {
    transport: Box<dyn Transport>,
    /// The commands in arrival order, with out-of-band Stops included.
    pub(super) commands: Vec<BuiltinCommand>,
    /// The Stop requests that used out-of-band admission.
    pub(super) stop_cancels: Vec<StopCancel>,
}

impl Runner {
    /// Make an empty runner with the checkout ID from the link exchange.
    pub(super) fn new(checkout_id: &str) -> Self {
        Self {
            hello: Hello {
                protocol_version: PROTOCOL_VERSION,
                runner_id: RunnerId::new(checkout_id).unwrap(),
                stream_id: StreamId::new("restart-stream").unwrap(),
                process_start_id: ProcessStartId::new("restart-process").unwrap(),
                release: Release {
                    version: "1.0.0".into(),
                    target: "x86_64-unknown-linux-gnu".into(),
                    features: Vec::new(),
                },
                agents: vec![AgentOffer {
                    agent: Agent::Claude,
                    version: "1.0.0".into(),
                    login_kinds: vec![LoginKind::ApiKey],
                }],
                roots: vec![RootId::new("repo").unwrap()],
                capabilities: Vec::new(),
                extensions: Vec::new(),
                command_budget: Some(Count::new(32).unwrap()),
                notice_budget: Some(Count::new(32).unwrap()),
                stop_cancel: Some(True::default()),
            },
            journal: Journal::default(),
            diff: None,
            turns: Turns::default(),
        }
    }

    /// Accept a channel, replay the pending outbox and send the next ready event.
    pub(super) async fn open(&mut self, peer: &mut Peer) -> Channel {
        let opened = time::timeout(GUARD, peer.runners.recv()).await;
        assert!(
            matches!(opened, Ok(Some(_))),
            "expected the API to open a runner channel for the queued turn"
        );
        let RunnerChannel { reader, writer } = opened.unwrap().unwrap();
        let transport = stdio::attach(reader, writer);
        let hello = Message::Hello(self.hello.clone());
        guarded(transport.send(&hello)).await.unwrap();
        let frame = guarded(transport.receive()).await.unwrap();
        let Some(Message::Welcome(welcome)) = frame.map(|frame| frame.decode().unwrap()) else {
            unreachable!("expected a welcome on the runner channel");
        };
        assert_eq!(welcome.stream_id, self.hello.stream_id);
        assert_eq!(welcome.command_budget, self.hello.command_budget);
        assert_eq!(welcome.notice_budget, self.hello.notice_budget);
        assert_eq!(welcome.stop_cancel, self.hello.stop_cancel);
        assert!(welcome.confirmed_through.get() >= self.journal.confirmed);
        self.journal.confirm(welcome.confirmed_through);
        guarded(self.journal.replay(transport.as_ref())).await;
        let channel = Channel {
            transport,
            commands: Vec::new(),
            stop_cancels: Vec::new(),
        };
        guarded(self.emit(&channel, BuiltinEvent::RunnerReady)).await;
        channel
    }

    /// Take commands and confirmations until the given outbox position is durable.
    pub(super) async fn wait_for_confirmation(
        &mut self,
        channel: &mut Channel,
        through: u64,
        description: &str,
    ) {
        self.wait_until(
            channel,
            |runner, _| runner.journal.confirmed >= through,
            description,
        )
        .await;
    }

    /// Take commands and confirmations until this channel has received the expected commands.
    pub(super) async fn wait_for_commands(
        &mut self,
        channel: &mut Channel,
        count: usize,
        description: &str,
    ) {
        self.wait_until(
            channel,
            |_, channel| channel.commands.len() >= count,
            description,
        )
        .await;
    }

    async fn wait_until(
        &mut self,
        channel: &mut Channel,
        reached: impl Fn(&Self, &Channel) -> bool,
        description: &str,
    ) {
        let reached = time::timeout(GUARD, async {
            while !reached(self, channel) {
                let Some(frame) = channel.transport.receive().await.unwrap() else {
                    return false;
                };
                match frame.decode().unwrap() {
                    Message::Confirm(confirm) => {
                        assert_eq!(confirm.stream_id, self.hello.stream_id);
                        self.journal.confirm(confirm.through_event_number);
                    }
                    Message::Command(Command::Builtin(command)) => {
                        self.execute(channel, &command).await;
                        channel.commands.push(command);
                    }
                    Message::StopCancel(cancel) => {
                        self.cancel_stop(channel, &cancel).await;
                        channel
                            .commands
                            .push(BuiltinCommand::Stop(cancel.stop.clone()));
                        channel.stop_cancels.push(cancel);
                    }
                    message => unreachable!("unexpected message on runner channel: {message:?}"),
                }
            }
            true
        })
        .await;
        assert_eq!(
            reached.ok(),
            Some(true),
            "expected {description}, last confirmation: {}, commands received: {}",
            self.journal.confirmed,
            channel.commands.len()
        );
    }

    /// Save and send the next piece of the running turn's reply.
    pub(super) async fn delta(&mut self, channel: &Channel, turn: &TurnId, text: &str) {
        let delta = BuiltinEvent::AssistantDelta(AssistantDelta {
            turn: self.turns.context(turn).clone(),
            message_id: MessageId::new("assistant-reply").unwrap(),
            text: text.into(),
        });
        self.emit(channel, delta).await;
    }

    async fn execute(&mut self, channel: &Channel, command: &BuiltinCommand) {
        match command {
            BuiltinCommand::Turn(turn) => self.start_turn(channel, turn).await,
            BuiltinCommand::FileDiff(command) => {
                let Some(result) = self.diff.clone() else {
                    unreachable!("test must supply a diff outcome");
                };
                channel
                    .transport
                    .send(&Message::Reply(Reply::FileDiff(FileDiffReply {
                        command_id: command.command_id.clone(),
                        result,
                    })))
                    .await
                    .unwrap();
            }
            BuiltinCommand::Stop(stop) => {
                if self.turns.signal_stop(stop) {
                    self.finish_stopped_turn(channel, &stop.turn_id).await;
                }
            }
            BuiltinCommand::Message(message) => {
                assert!(!self.turns.is_running(&message.thread_id, &message.turn_id));
                self.emit(
                    channel,
                    BuiltinEvent::RunnerWarning(RunnerWarning {
                        diagnostic: Diagnostic {
                            code: DiagnosticCode::new("turn_not_running").unwrap(),
                            message: "The turn is not running.".into(),
                        },
                        thread_id: None,
                        turn_id: None,
                        command_id: Some(message.command_id.clone()),
                    }),
                )
                .await;
            }
            command => unreachable!("unexpected command on runner channel: {command:?}"),
        }
    }

    async fn start_turn(&mut self, channel: &Channel, command: &TurnCommand) {
        let Some(started) = self.turns.start(command) else {
            return;
        };
        self.emit(channel, BuiltinEvent::TurnStarted(started)).await;
        self.delta(channel, &command.turn_id, "first ").await;
        self.delta(channel, &command.turn_id, "second ").await;
    }

    async fn cancel_stop(&mut self, channel: &Channel, cancel: &StopCancel) {
        let known = self.turns.signal_stop(&cancel.stop);
        channel
            .transport
            .send(&Message::StopCancelResult(StopCancelResult {
                request: cancel.request,
                known,
            }))
            .await
            .unwrap();
    }

    /// Simulate the exit of the agent process after it receives the Stop signal.
    pub(super) async fn finish_stopped_turn(&mut self, channel: &Channel, turn: &TurnId) {
        if let Some(completed) = self.turns.finish_stopped(turn) {
            self.emit(channel, BuiltinEvent::TurnCompleted(completed))
                .await;
        }
    }

    /// Finish the turn locally so the next steering command will be refused.
    pub(super) fn finish_running(&mut self, turn: &TurnId) -> TurnCompleted {
        self.turns.finish_running(turn)
    }

    /// Save an event in the outbox and send it to the API.
    pub(super) async fn emit(&mut self, channel: &Channel, event: BuiltinEvent) {
        self.journal
            .emit(channel.transport.as_ref(), &self.hello.stream_id, event)
            .await;
    }
}
