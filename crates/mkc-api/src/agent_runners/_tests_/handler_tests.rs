//! Production runner handshake and secret denial over an in-process channel.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use mkc_domain::ids::ProjectId;
use mkc_store_pg::runner::RunnerStoresMock;
use mokly_link::channel::RunnerChannel;
use runner_protocol::codec::Message;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_protocol::envelope::{Confirm, EventEnvelope, EventHeader};
use runner_protocol::events::{BuiltinEvent, Event};
use runner_protocol::extensions::ExtensionName;
use runner_protocol::handshake::{Capability, Hello, KnownCapability, PROTOCOL_VERSION, Release};
use runner_protocol::ids::{
    CommandId, ProcessStartId, RequestId, RootId, RunnerId, SecretName, StreamId, ThreadId, TurnId,
};
use runner_protocol::secrets::{SecretDeny, SecretRequest};
use runner_protocol::wire::{Count, PositiveCount, Timestamp, True};
use runner_receiver::transport::{Transport, stdio};
use runner_receiver::{MemoryStore, RunnerStore, ThreadCommand};
use tokio::io::{duplex, split};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::super::fixtures::SANDBOX;
use super::super::queue::CommandQueueMock;
use super::{HeldLink, LinkRunnerHandler, RunnerHandler, RunnerWakes};

fn hello() -> Hello {
    Hello {
        protocol_version: PROTOCOL_VERSION,
        runner_id: RunnerId::new("branch-1").unwrap(),
        stream_id: StreamId::new("stream-1").unwrap(),
        process_start_id: ProcessStartId::new("process-1").unwrap(),
        release: Release {
            version: "0.1.0".to_owned(),
            target: "test".to_owned(),
            features: Vec::new(),
        },
        agents: Vec::new(),
        roots: vec![RootId::new("repo").unwrap()],
        command_budget: Some(Count::new(32).unwrap()),
        notice_budget: Some(Count::new(32).unwrap()),
        stop_cancel: Some(True::default()),
        capabilities: vec![Capability::Known(KnownCapability::Attachments)],
        extensions: vec![ExtensionName::new("example").unwrap()],
    }
}

async fn read(peer: &dyn Transport) -> Message {
    peer.receive().await.unwrap().unwrap().decode().unwrap()
}

#[tokio::test]
async fn denies_a_committed_secret_request_with_a_stable_id() {
    let hello = hello();
    let store = Arc::new(MemoryStore::default());
    let thread_id = ThreadId::new("thread-1").unwrap();
    let turn_id = TurnId::new("turn-1").unwrap();
    store
        .prepare_command(
            &hello.runner_id,
            &hello.stream_id,
            &ThreadCommand {
                thread_id: thread_id.clone(),
                register_turn: Some(turn_id.clone()),
                check_turn_only: false,
                notice_ids: Vec::new(),
            },
        )
        .await
        .unwrap();
    let handler = LinkRunnerHandler {
        stores: Arc::new(Unimock::new(
            RunnerStoresMock::bind
                .some_call(matching!(&SANDBOX))
                .returns(store.clone() as Arc<dyn RunnerStore>),
        )),
        queue: Arc::new(Unimock::new(
            CommandQueueMock::waiting
                .each_call(matching!(&SANDBOX))
                .answers(&|_, _| Ok(Vec::new())),
        )),
        seal: Arc::new(Unimock::new(())),
        wakes: Arc::new(RunnerWakes::default()),
        diff_channels: Default::default(),
        receipt_wake: Arc::new(tokio::sync::Notify::new()),
    };
    let (backend, runner) = duplex(4096);
    let (reader, writer) = split(backend);
    let (runner_in, runner_out) = split(runner);
    let peer = stdio::attach(runner_in, runner_out);
    let task = tokio::spawn(handler.serve(
        HeldLink {
            link_id: Uuid::from_u128(2),
            sandbox_id: SANDBOX,
            project_id: ProjectId(Uuid::from_u128(3)),
            branch: "branch-1".to_owned(),
        },
        RunnerChannel {
            reader: Box::new(reader),
            writer: Box::new(writer),
        },
    ));
    peer.send(&Message::Hello(hello.clone())).await.unwrap();
    let welcome = read(peer.as_ref()).await;
    let Message::Welcome(welcome) = welcome else {
        panic!("expected a welcome, got {welcome:?}");
    };
    assert_eq!(welcome.confirmed_through, Count::ZERO);
    assert_eq!(welcome.command_budget, Some(Count::new(32).unwrap()));
    assert_eq!(welcome.notice_budget, Some(Count::new(32).unwrap()));
    assert_eq!(welcome.stop_cancel, Some(True::default()));
    assert!(welcome.capabilities.is_empty());
    assert!(welcome.extensions.is_empty());
    assert!(welcome.tools.is_empty());
    let request_id = RequestId::new("request-1").unwrap();
    peer.send(&Message::Event(EventEnvelope {
        header: EventHeader {
            stream_id: hello.stream_id.clone(),
            event_number: PositiveCount::ONE,
            occurred_at: Timestamp::from_millis(1000).unwrap(),
        },
        event: Event::Builtin(BuiltinEvent::SecretRequest(SecretRequest {
            request_id: request_id.clone(),
            thread_id,
            turn_id,
            names: vec![SecretName::new("PREVIEW_TOKEN").unwrap()],
            command: "preview".to_owned(),
            reason: None,
            expires_at: Timestamp::from_millis(91_000).unwrap(),
        })),
    }))
    .await
    .unwrap();
    let first = read(peer.as_ref()).await;
    let second = read(peer.as_ref()).await;
    let (confirm, deny) = if matches!(first, Message::Confirm(_)) {
        (first, second)
    } else {
        (second, first)
    };
    assert_eq!(
        confirm,
        Message::Confirm(Confirm {
            stream_id: hello.stream_id.clone(),
            through_event_number: Count::new(1).unwrap(),
        })
    );
    assert_eq!(
        deny,
        Message::Command(Command::Builtin(BuiltinCommand::SecretDeny(SecretDeny {
            command_id: CommandId::new("deny-request-1").unwrap(),
            request_id,
            message: None,
        })))
    );
    let stored = store
        .load_stream(&hello.runner_id, &hello.stream_id)
        .await
        .unwrap();
    assert_eq!(stored.confirmed_through, Some(PositiveCount::ONE));
    drop(peer);
    task.await.unwrap();
}
