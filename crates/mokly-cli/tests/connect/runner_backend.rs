//! Talk to the embedded runner through a test host's runner channel.

use std::sync::Arc;

use async_trait::async_trait;
use mokly_link::channel::RunnerChannel;
use mokly_link::host::HostLink;
use runner_core::protocol::codec::{self, Message};
use runner_core::protocol::envelope::EventEnvelope;
use runner_core::protocol::events::{BuiltinEvent, Event};
use runner_core::protocol::handshake::{Hello, Welcome};
use runner_core::protocol::sensitive::SensitiveString;
use runner_core::protocol::turn_events::{TurnContext, TurnEndState};
use runner_core::protocol::wire::Count;
use runner_receiver::{Acceptance, MemoryStore, Receiver, WelcomeOptions};
use runner_transport::{Transport, stdio};
use serde_json::json;

pub(super) const TURN_TOKEN: &str = "fixture-turn-token";

/// Open the wire protocol over the real link's HTTP/2 channel.
pub(super) async fn open(link: &dyn HostLink) -> Box<dyn Transport> {
    let RunnerChannel { reader, writer } = link.open_runner().await.unwrap();
    stdio::attach(reader, writer)
}

struct Allow;

#[async_trait]
impl Acceptance for Allow {
    async fn accept(&self, _: &Hello, _: Option<&SensitiveString>) -> Option<WelcomeOptions> {
        Some(WelcomeOptions::default())
    }
}

/// Accept the real runner with the backend library and its memory store.
pub(super) async fn accept(link: &dyn HostLink) -> Receiver {
    Receiver::accept(
        open(link).await,
        None,
        Arc::new(MemoryStore::default()),
        &Allow,
    )
    .await
    .unwrap()
}

/// Read one hello without starting an automatic confirmation loop.
pub(super) async fn hello(transport: &dyn Transport) -> Hello {
    let Message::Hello(hello) = message(transport).await else {
        panic!("expected a runner hello");
    };
    hello
}

/// Accept the hello at the given durable position without confirming new events.
pub(super) async fn welcome(transport: &dyn Transport, hello: &Hello, confirmed_through: Count) {
    transport
        .send(&Message::Welcome(Welcome {
            protocol_version: hello.protocol_version,
            accepted_protocol_versions: vec![hello.protocol_version],
            stream_id: hello.stream_id.clone(),
            confirmed_through,
            capabilities: Vec::new(),
            extensions: Vec::new(),
            tools: Vec::new(),
            command_budget: None,
            notice_budget: None,
            stop_cancel: None,
        }))
        .await
        .unwrap();
}

/// Build a valid Claude turn with a fixture credential.
pub(super) fn turn(
    thread: &str,
    turn: &str,
    gateway: &str,
    git_credential_url: Option<&str>,
) -> Message {
    codec::decode(
        &serde_json::to_vec(&json!({
            "type": "turn", "commandId": format!("start-{turn}"),
            "threadId": thread, "turnId": turn,
            "choice": {"agent": "claude", "model": "fixture", "effort": "low", "fast": false},
            "message": {"id": format!("message-{turn}"), "text": "Test input"},
            "credential": {
                "gatewayUrl": gateway,
                "gitCredentialUrl": git_credential_url,
                "token": TURN_TOKEN,
                "loginKind": "api-key"
            }
        }))
        .unwrap(),
    )
    .unwrap()
}

/// Wait for the initial reports to finish before sending turns.
pub(super) async fn ready(transport: &dyn Transport) {
    while numbered(transport).await.event != Event::Builtin(BuiltinEvent::RunnerReady) {}
}

/// Read one numbered event without confirming it.
pub(super) async fn numbered(transport: &dyn Transport) -> EventEnvelope {
    let Message::Event(event) = message(transport).await else {
        panic!("expected a numbered event");
    };
    event
}

/// Read a completed turn and expose its context and end state.
pub(super) async fn turn_end(transport: &dyn Transport) -> (TurnContext, TurnEndState) {
    loop {
        if let Some(end) = completed(&numbered(transport).await.event) {
            return end;
        }
    }
}

/// Read the result of a completed turn or surface a failed turn in the test.
pub(super) fn completed(event: &Event) -> Option<(TurnContext, TurnEndState)> {
    match event {
        Event::Builtin(BuiltinEvent::TurnCompleted(end)) => Some((end.turn.clone(), end.state)),
        Event::Builtin(BuiltinEvent::TurnFailed(end)) => panic!("turn failed: {:?}", end.error),
        _ => None,
    }
}

async fn message(transport: &dyn Transport) -> Message {
    transport
        .receive()
        .await
        .unwrap()
        .expect("expected a message")
        .decode()
        .unwrap()
}
