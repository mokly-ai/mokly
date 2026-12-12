//! Confirm events through the runner receiver without starting the projector.

use mkc_store_interface::agent_sessions::SessionEventKind;
use runner_protocol::codec::Message;
use runner_protocol::envelope::{EventEnvelope, EventHeader};
use runner_protocol::events::{BuiltinEvent, Event};
use runner_protocol::handshake::{Hello, PROTOCOL_VERSION, Release};
use runner_protocol::ids::{ProcessStartId, RootId, RunnerId, StreamId, ThreadId, TurnId};
use runner_protocol::sensitive::SensitiveString;
use runner_protocol::wire::{PositiveCount, Timestamp};
use runner_receiver::transport::{Transport, stdio};
use runner_receiver::{
    Acceptance, CommandPreparation, Received, Receiver, StoredEvent, ThreadCommand, WelcomeOptions,
    async_trait,
};
use serde_json::Value;
use tokio::io::{duplex, split};
use uuid::Uuid;

use crate::api_transaction;

use super::support::Fixture;

pub(super) const RUNNER: &str = "turn-fixture-runner";
const STREAM: &str = "turn-fixture-stream";

struct TestAcceptance;

#[async_trait]
impl Acceptance for TestAcceptance {
    async fn accept(&self, _: &Hello, _: Option<&SensitiveString>) -> Option<WelcomeOptions> {
        Some(WelcomeOptions::default())
    }
}

pub(super) struct ReceiptFeed {
    receiver: Receiver,
    runner: Box<dyn Transport>,
    stream: StreamId,
    next: u64,
}

impl ReceiptFeed {
    pub(super) async fn open(fixture: &Fixture, sandbox: Uuid, session: Uuid, turn: Uuid) -> Self {
        let store = fixture.runner_store(sandbox);
        let runner_id = RunnerId::new(RUNNER).unwrap();
        let stream = StreamId::new(STREAM).unwrap();
        let ready = store
            .prepare_command(
                &runner_id,
                &stream,
                &ThreadCommand {
                    thread_id: ThreadId::new(session.to_string()).unwrap(),
                    register_turn: Some(TurnId::new(turn.to_string()).unwrap()),
                    check_turn_only: false,
                    notice_ids: Vec::new(),
                },
            )
            .await
            .unwrap();
        assert_eq!(
            ready,
            CommandPreparation::Ready {
                read_notice_ids: Default::default()
            }
        );
        let (runner, backend) = duplex(64 * 1024);
        let (runner_read, runner_write) = split(runner);
        let (backend_read, backend_write) = split(backend);
        let runner = stdio::attach(runner_read, runner_write);
        runner
            .send(&Message::Hello(Hello {
                protocol_version: PROTOCOL_VERSION,
                runner_id,
                stream_id: stream.clone(),
                process_start_id: ProcessStartId::new("test-process").unwrap(),
                release: Release {
                    version: "0.1.0".into(),
                    target: "test".into(),
                    features: Vec::new(),
                },
                agents: Vec::new(),
                roots: vec![RootId::new("repo").unwrap()],
                capabilities: Vec::new(),
                extensions: Vec::new(),
                command_budget: None,
                notice_budget: None,
                stop_cancel: None,
            }))
            .await
            .unwrap();
        let receiver = Receiver::accept(
            stdio::attach(backend_read, backend_write),
            None,
            store,
            &TestAcceptance,
        )
        .await
        .unwrap();
        assert!(matches!(
            receive(runner.as_ref()).await,
            Message::Welcome(_)
        ));
        Self {
            receiver,
            runner,
            stream,
            next: 1,
        }
    }

    pub(super) async fn confirm(&mut self, event: Value) {
        let event: BuiltinEvent = serde_json::from_value(event).unwrap();
        self.runner
            .send(&Message::Event(EventEnvelope {
                header: EventHeader {
                    stream_id: self.stream.clone(),
                    event_number: PositiveCount::new(self.next).unwrap(),
                    occurred_at: Timestamp::from_millis(0).unwrap(),
                },
                event: Event::Builtin(event),
            }))
            .await
            .unwrap();
        assert!(matches!(
            self.receiver.next().await.unwrap().unwrap(),
            Received::Event(delivery) if matches!(&delivery.event, StoredEvent::Builtin(_))
        ));
        let confirmation = receive(self.runner.as_ref()).await;
        assert_eq!(
            match confirmation {
                Message::Confirm(confirm) => Some(confirm.through_event_number.get()),
                _ => None,
            },
            Some(self.next)
        );
        self.next += 1;
    }
}

async fn receive(peer: &dyn Transport) -> Message {
    peer.receive().await.unwrap().unwrap().decode().unwrap()
}

pub(super) fn events(fixture: &Fixture, session: Uuid) -> Vec<SessionEventKind> {
    api_transaction::run(
        fixture.store.as_ref(),
        true,
        "read fixture log",
        |queries| {
            Ok(queries
                .agent_session_events(session, 1, 20)?
                .into_iter()
                .map(|event| event.kind)
                .collect())
        },
    )
    .unwrap()
}
