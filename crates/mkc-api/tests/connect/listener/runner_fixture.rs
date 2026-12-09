//! One runner process that keeps its journal when the machine reconnects.

use std::collections::HashMap;
use std::collections::hash_map::Entry;

use mokly_link::channel::RunnerChannel;
use runner_protocol::codec::Message;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::credentials::LoginKind;
use runner_protocol::events::BuiltinEvent;
use runner_protocol::handshake::{AgentOffer, Hello, PROTOCOL_VERSION, Release};
use runner_protocol::ids::{MessageId, ProcessStartId, RootId, RunnerId, StreamId, TurnId};
use runner_protocol::turn_events::{
    AssistantDelta, TurnCompleted, TurnContext, TurnEndState, TurnStarted,
};
use runner_protocol::turns::{Agent, TurnCommand, TurnControl};
use runner_protocol::wire::Count;
use runner_receiver::transport::{Transport, stdio};
use tokio::time;

use crate::machine_fixture::{GUARD, Peer, guarded};

use super::runner_journal::{Journal, event_time};

/// The runner's identity, outbox and turn records across both links.
pub(super) struct Runner {
    /// The handshake offer shared by both channels.
    pub(super) hello: Hello,
    /// The saved outbox and emission log for this process.
    pub(super) journal: Journal,
    turns: HashMap<TurnId, TurnRecord>,
}

struct TurnRecord {
    context: TurnContext,
    user_message_id: MessageId,
    ended: bool,
}

/// One wire channel and its command history.
pub(super) struct Channel {
    transport: Box<dyn Transport>,
    /// The commands received on this channel in order of arrival.
    pub(super) commands: Vec<BuiltinCommand>,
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
                command_budget: None,
                notice_budget: None,
                stop_cancel: None,
            },
            journal: Journal::default(),
            turns: HashMap::new(),
        }
    }

    /// Accept a channel, replay the pending outbox and send the next ready event.
    pub(super) async fn open(&mut self, peer: &mut Peer) -> Channel {
        let RunnerChannel { reader, writer } = guarded(peer.runners.recv()).await.unwrap();
        let transport = stdio::attach(reader, writer);
        let hello = Message::Hello(self.hello.clone());
        guarded(transport.send(&hello)).await.unwrap();
        let frame = guarded(transport.receive()).await.unwrap();
        let Some(Message::Welcome(welcome)) = frame.map(|frame| frame.decode().unwrap()) else {
            unreachable!("expected a welcome on the runner channel");
        };
        assert_eq!(welcome.stream_id, self.hello.stream_id);
        assert!(welcome.confirmed_through.get() >= self.journal.confirmed);
        self.journal.confirm(welcome.confirmed_through);
        guarded(self.journal.replay(transport.as_ref())).await;
        let channel = Channel {
            transport,
            commands: Vec::new(),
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
        let reached = time::timeout(GUARD, async {
            while self.journal.confirmed < through {
                let Some(frame) = channel.transport.receive().await.unwrap() else {
                    return false;
                };
                let confirm = match frame.decode().unwrap() {
                    Message::Confirm(confirm) => confirm,
                    Message::Command(Command::Builtin(command)) => {
                        self.execute(channel, &command).await;
                        channel.commands.push(command);
                        continue;
                    }
                    message => unreachable!("unexpected message on runner channel: {message:?}"),
                };
                assert_eq!(confirm.stream_id, self.hello.stream_id);
                self.journal.confirm(confirm.through_event_number);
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
        let record = self.turns.get(turn).unwrap();
        let delta = BuiltinEvent::AssistantDelta(AssistantDelta {
            turn: record.context.clone(),
            message_id: MessageId::new("assistant-reply").unwrap(),
            text: text.into(),
        });
        self.emit(channel, delta).await;
    }

    async fn execute(&mut self, channel: &Channel, command: &BuiltinCommand) {
        match command {
            BuiltinCommand::Turn(turn) => self.start_turn(channel, turn).await,
            BuiltinCommand::Stop(stop) => self.stop_turn(channel, stop).await,
            command => unreachable!("unexpected command on runner channel: {command:?}"),
        }
    }

    async fn start_turn(&mut self, channel: &Channel, command: &TurnCommand) {
        let Entry::Vacant(entry) = self.turns.entry(command.turn_id.clone()) else {
            return;
        };
        let context = TurnContext {
            thread_id: command.thread_id.clone(),
            turn_id: command.turn_id.clone(),
        };
        entry.insert(TurnRecord {
            context: context.clone(),
            user_message_id: command.message.id.clone(),
            ended: false,
        });
        let started = BuiltinEvent::TurnStarted(TurnStarted {
            turn: context,
            choice: command.choice.clone(),
            message_ids: vec![command.message.id.clone()],
            started_at: event_time(),
        });
        self.emit(channel, started).await;
        self.delta(channel, &command.turn_id, "first ").await;
        self.delta(channel, &command.turn_id, "second ").await;
    }

    async fn stop_turn(&mut self, channel: &Channel, command: &TurnControl) {
        let Some(record) = self.turns.get_mut(&command.turn_id) else {
            return;
        };
        if record.ended {
            return;
        }
        record.ended = true;
        let completed = BuiltinEvent::TurnCompleted(TurnCompleted {
            turn: record.context.clone(),
            state: TurnEndState::Stopped,
            duration_ms: Count::ZERO,
            files: Vec::new(),
            omitted_file_count: Count::ZERO,
            user_message_ids: vec![record.user_message_id.clone()],
            files_unavailable: None,
            end_reason: None,
        });
        self.emit(channel, completed).await;
    }

    async fn emit(&mut self, channel: &Channel, event: BuiltinEvent) {
        self.journal
            .emit(channel.transport.as_ref(), &self.hello.stream_id, event)
            .await;
    }
}
