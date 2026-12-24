//! Talk to the embedded runner through a test host's runner channel.

use std::io;
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll};

use async_trait::async_trait;
use mokly_link::channel::RunnerChannel;
use mokly_link::host::HostLink;
use runner_core::protocol::codec::{self, Message};
use runner_core::protocol::envelope::EventEnvelope;
use runner_core::protocol::events::{BuiltinEvent, Event};
use runner_core::protocol::handshake::{Capability, Hello, Welcome};
use runner_core::protocol::sensitive::SensitiveString;
use runner_core::protocol::turn_events::{TurnContext, TurnEndState};
use runner_core::protocol::wire::Count;
use runner_receiver::{Acceptance, MemoryStore, Receiver, WelcomeOptions};
use runner_transport::{Transport, stdio};
use serde_json::json;
use tokio::io::{AsyncWrite, AsyncWriteExt};

pub(super) const TURN_TOKEN: &str = "fixture-turn-token";

/// Open the wire protocol over the real link's HTTP/2 channel.
pub(super) async fn open(link: &dyn HostLink) -> Box<dyn Transport> {
    let RunnerChannel { reader, writer } = link.open_runner().await.unwrap();
    stdio::attach(reader, writer)
}

/// Open a runner channel with an independent handle to end its request body.
pub(super) async fn open_with_request(link: &dyn HostLink) -> (Box<dyn Transport>, RequestWriter) {
    let RunnerChannel { reader, writer } = link.open_runner().await.unwrap();
    let writer = RequestWriter(Arc::new(Mutex::new(writer)));
    (stdio::attach(reader, writer.clone()), writer)
}

/// Keep the request writer accessible while stdio owns the reader.
#[derive(Clone)]
pub(super) struct RequestWriter(Arc<Mutex<Box<dyn AsyncWrite + Send + Unpin>>>);

impl RequestWriter {
    /// End the request and drain the response before the host reopens the channel.
    pub(super) async fn close(mut self, transport: &dyn Transport) {
        self.shutdown().await.unwrap();
        while transport.receive().await.unwrap().is_some() {}
    }
}

impl AsyncWrite for RequestWriter {
    fn poll_write(
        self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        bytes: &[u8],
    ) -> Poll<io::Result<usize>> {
        Pin::new(&mut *self.0.lock().unwrap()).poll_write(cx, bytes)
    }

    fn poll_flush(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut *self.0.lock().unwrap()).poll_flush(cx)
    }

    fn poll_shutdown(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut *self.0.lock().unwrap()).poll_shutdown(cx)
    }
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
    welcome_with_capabilities(transport, hello, confirmed_through, Vec::new()).await;
}

/// Accept only the listed capabilities without confirming new events.
pub(super) async fn welcome_with_capabilities(
    transport: &dyn Transport,
    hello: &Hello,
    confirmed_through: Count,
    capabilities: Vec<Capability>,
) {
    transport
        .send(&Message::Welcome(Welcome {
            protocol_version: hello.protocol_version,
            accepted_protocol_versions: vec![hello.protocol_version],
            stream_id: hello.stream_id.clone(),
            confirmed_through,
            capabilities,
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

/// Read the terminal event, or return none if the channel ends first.
pub(super) async fn turn_outcome(transport: &dyn Transport) -> Option<BuiltinEvent> {
    while let Some(frame) = transport.receive().await.unwrap() {
        if let Message::Event(EventEnvelope {
            event:
                Event::Builtin(event @ (BuiltinEvent::TurnCompleted(_) | BuiltinEvent::TurnFailed(_))),
            ..
        }) = frame.decode().unwrap()
        {
            return Some(event);
        }
    }
    None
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
    let frame = transport.receive().await.unwrap();
    assert!(
        frame.is_some(),
        "runner channel closed before the next message"
    );
    frame.unwrap().decode().unwrap()
}
