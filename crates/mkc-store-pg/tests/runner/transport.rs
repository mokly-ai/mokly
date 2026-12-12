//! In-process receiver connections that play the runner's side of the protocol.

use std::sync::Arc;

use runner_receiver::protocol::codec::Message;
use runner_receiver::protocol::envelope::{EventEnvelope, EventHeader};
use runner_receiver::protocol::events::{BuiltinEvent, Event};
use runner_receiver::protocol::handshake::{Hello, PROTOCOL_VERSION, Release};
use runner_receiver::protocol::ids::{ProcessStartId, RootId, RunnerId, StreamId};
use runner_receiver::protocol::sensitive::SensitiveString;
use runner_receiver::protocol::wire::{PositiveCount, Timestamp};
use runner_receiver::transport::{Transport, stdio};
use runner_receiver::{Acceptance, Receiver, RunnerStore, WelcomeOptions, async_trait};
use tokio::io::{duplex, split};

struct ExpectedRunner(RunnerId);

#[async_trait]
impl Acceptance for ExpectedRunner {
    async fn accept(
        &self,
        hello: &Hello,
        bearer: Option<&SensitiveString>,
    ) -> Option<WelcomeOptions> {
        (hello.runner_id == self.0 && bearer.is_none()).then(WelcomeOptions::default)
    }
}

pub(super) async fn attach(
    store: Arc<dyn RunnerStore>,
    runner: &RunnerId,
    stream: &StreamId,
) -> (Receiver, Box<dyn Transport>) {
    let (backend, client) = duplex(4096);
    let (backend_input, backend_output) = split(backend);
    let (client_input, client_output) = split(client);
    let transport = stdio::attach(client_input, client_output);
    transport
        .send(&Message::Hello(Hello {
            protocol_version: PROTOCOL_VERSION,
            runner_id: runner.clone(),
            stream_id: stream.clone(),
            process_start_id: ProcessStartId::new("fixture-process").unwrap(),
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
    let backend = Receiver::accept(
        stdio::attach(backend_input, backend_output),
        None,
        store,
        &ExpectedRunner(runner.clone()),
    )
    .await
    .unwrap();
    assert!(matches!(
        receive(transport.as_ref()).await,
        Message::Welcome(_)
    ));
    (backend, transport)
}

pub(super) async fn send(
    transport: &dyn Transport,
    stream: &StreamId,
    number: u64,
    event: BuiltinEvent,
) {
    transport
        .send(&Message::Event(EventEnvelope {
            header: EventHeader {
                stream_id: stream.clone(),
                event_number: PositiveCount::new(number).unwrap(),
                occurred_at: Timestamp::from_millis(0).unwrap(),
            },
            event: Event::Builtin(event),
        }))
        .await
        .unwrap();
}

pub(super) async fn receive(transport: &dyn Transport) -> Message {
    transport
        .receive()
        .await
        .unwrap()
        .unwrap()
        .decode()
        .unwrap()
}

pub(super) async fn confirm(transport: &dyn Transport, number: u64) {
    let message = receive(transport).await;
    assert!(
        matches!(message, Message::Confirm(confirm) if confirm.through_event_number.get() == number)
    );
}
