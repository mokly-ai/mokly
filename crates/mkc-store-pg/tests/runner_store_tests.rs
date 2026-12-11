//! Runner cursors, receipts, and command registrations of one sandbox record survive overlapping
//! connections.

#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)]

use std::sync::Arc;

use runner_receiver::protocol::codec::Message;
use runner_receiver::protocol::commands::{BuiltinCommand, Command};
use runner_receiver::protocol::events::BuiltinEvent;
use runner_receiver::protocol::files::reports::{FilesChanged, RefreshReport};
use runner_receiver::protocol::ids::{RootId, RunnerId, StreamId, ThreadId, TurnId};
use runner_receiver::protocol::refusals::RefusalReason;
use runner_receiver::protocol::turn_events::{TurnCompleted, TurnContext, TurnEndState};
use runner_receiver::protocol::wire::{Count, PositiveCount};
use runner_receiver::{
    CommandPreparation, Error, IncomingEvent, Received, RunnerStore, StoreError, StoreOutcome,
    StoredEvent, StreamPosition, ThreadCommand, async_trait,
};
use tokio::sync::Barrier;

#[path = "runner/binding_tests.rs"]
mod binding_tests;
#[path = "runner/finalizer_fence_tests.rs"]
mod finalizer_fence_tests;
#[path = "runner/pool_tests.rs"]
mod pool_tests;
#[path = "runner/receipt_rollback_tests.rs"]
mod receipt_rollback_tests;
#[path = "runner/support.rs"]
mod support;
#[path = "runner/transport.rs"]
mod transport;
#[path = "runner/turn_end_tests.rs"]
mod turn_end_tests;

use self::support::Fixture;
use self::transport::{attach, confirm, receive, send};

#[tokio::test]
async fn runner_receipts_resume_after_duplicate_refusal_and_gap() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let stream = StreamId::new("primary").unwrap();
    let (mut backend, client) = attach(fixture.connect(), &fixture.runner, &stream).await;
    assert_eq!(backend.welcome().confirmed_through.get(), 0);
    send(client.as_ref(), &stream, 1, BuiltinEvent::RunnerReady).await;
    assert!(matches!(backend.next().await, Some(Ok(Received::Event(_)))));
    confirm(client.as_ref(), 1).await;
    send(client.as_ref(), &stream, 1, BuiltinEvent::RunnerReady).await;
    confirm(client.as_ref(), 1).await;

    let root_id = RootId::new("repo").unwrap();
    send(
        client.as_ref(),
        &stream,
        2,
        BuiltinEvent::FilesChanged(FilesChanged {
            root_id: root_id.clone(),
            revision: PositiveCount::new(2).unwrap(),
            changes: Vec::new(),
            omitted_entry_count: None,
        }),
    )
    .await;
    let Some(Ok(Received::Event(refused))) = backend.next().await else {
        panic!("expected refusal")
    };
    assert!(
        matches!(refused.event, StoredEvent::Refused(marker) if marker.reason == RefusalReason::Invalid && marker.event_number.get() == 2)
    );
    confirm(client.as_ref(), 2).await;
    let Message::Command(Command::Builtin(BuiltinCommand::ReportRefresh(repair))) =
        receive(client.as_ref()).await
    else {
        panic!("expected report repair")
    };
    assert_eq!(repair.report, RefreshReport::Tree { root_id });
    send(client.as_ref(), &stream, 4, BuiltinEvent::RunnerReady).await;
    assert!(matches!(
        backend.next().await,
        Some(Err(Error::EventGap {
            received: 4,
            confirmed_through: 2
        }))
    ));

    let restored = fixture.connect();
    let position = restored
        .load_stream(&fixture.runner, &stream)
        .await
        .unwrap();
    assert_eq!(
        position.confirmed_through,
        Some(PositiveCount::new(2).unwrap())
    );
    assert_eq!(position.pending_repairs, vec![repair]);
    let receipts = fixture.receipts(&stream);
    assert_eq!(
        receipts
            .iter()
            .map(|row| row.event_number.get())
            .collect::<Vec<_>>(),
        vec![1, 2]
    );
    assert!(
        matches!(receipts[0].delivery.as_ref().map(|delivery| &delivery.event), Some(StoredEvent::Builtin(event)) if matches!(event.event, BuiltinEvent::RunnerReady))
    );
    assert!(
        matches!(receipts[1].delivery.as_ref().map(|delivery| &delivery.event), Some(StoredEvent::Refused(marker)) if marker.reason == RefusalReason::Invalid)
    );
}

#[tokio::test]
async fn runner_retries_receipt_and_checkpoint_after_a_commit_conflict() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    fixture.conflict_on_first_receipt_commit();
    let stream = StreamId::new("commit-conflict").unwrap();
    let (mut backend, client) = attach(fixture.connect(), &fixture.runner, &stream).await;
    send(client.as_ref(), &stream, 1, BuiltinEvent::RunnerReady).await;
    assert!(matches!(backend.next().await, Some(Ok(Received::Event(_)))));
    confirm(client.as_ref(), 1).await;
    let restored = fixture.connect();
    let position = restored
        .load_stream(&fixture.runner, &stream)
        .await
        .unwrap();
    assert_eq!(position.confirmed_through, Some(PositiveCount::ONE));
    let receipts = fixture.receipts(&stream);
    assert_eq!(receipts.len(), 1);
    assert_eq!(receipts[0].event_number, PositiveCount::ONE);
}

#[tokio::test]
async fn runner_command_lookup_does_not_register_a_turn_and_preparation_survives_reload() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let stream = StreamId::new("commands").unwrap();
    let turn = TurnContext {
        thread_id: ThreadId::new("thread").unwrap(),
        turn_id: TurnId::new("turn").unwrap(),
    };
    let mut command = ThreadCommand {
        thread_id: turn.thread_id.clone(),
        register_turn: Some(turn.turn_id.clone()),
        check_turn_only: true,
        notice_ids: Vec::new(),
    };
    let store = fixture.connect();
    assert_eq!(
        store
            .prepare_command(&fixture.runner, &stream, &command)
            .await
            .unwrap(),
        CommandPreparation::TurnUnknown
    );
    assert_eq!(fixture.checkpoint_count(), 0);
    command.check_turn_only = false;
    let ready = CommandPreparation::Ready {
        read_notice_ids: Default::default(),
    };
    assert_eq!(
        store
            .prepare_command(&fixture.runner, &stream, &command)
            .await
            .unwrap(),
        ready
    );
    command.check_turn_only = true;
    let restored = fixture.connect();
    assert_eq!(
        restored
            .prepare_command(&fixture.runner, &stream, &command)
            .await
            .unwrap(),
        ready
    );
    let (mut backend, client) = attach(restored, &fixture.runner, &stream).await;
    let end = BuiltinEvent::TurnCompleted(TurnCompleted {
        turn: turn.clone(),
        state: TurnEndState::Finished,
        duration_ms: Count::new(1).unwrap(),
        files: Vec::new(),
        omitted_file_count: Count::ZERO,
        user_message_ids: Vec::new(),
        files_unavailable: None,
        end_reason: None,
    });
    send(client.as_ref(), &stream, 1, end.clone()).await;
    assert!(matches!(backend.next().await, Some(Ok(Received::Event(_)))));
    confirm(client.as_ref(), 1).await;

    let reopened = fixture.connect();
    let receipts = fixture.receipts(&stream);
    assert_eq!(receipts.len(), 1);
    assert_eq!(receipts[0].event_number, PositiveCount::ONE);
    let delivery = receipts[0].delivery.as_ref().unwrap();
    assert_eq!(delivery.ended_turn.as_ref(), Some(&turn));
    assert!(matches!(&delivery.event, StoredEvent::Builtin(event) if event.event == end));
    let new_stream = StreamId::new("commands-after-end").unwrap();
    assert_eq!(
        reopened
            .prepare_command(&fixture.runner, &new_stream, &command)
            .await
            .unwrap(),
        CommandPreparation::TurnEnded
    );
}

struct OverlappingStore {
    store: Arc<dyn RunnerStore>,
    arrivals: Arc<Barrier>,
}

#[async_trait]
impl RunnerStore for OverlappingStore {
    async fn load_stream(
        &self,
        runner: &RunnerId,
        stream: &StreamId,
    ) -> Result<StreamPosition, StoreError> {
        self.store.load_stream(runner, stream).await
    }

    async fn prepare_command(
        &self,
        runner: &RunnerId,
        stream: &StreamId,
        command: &ThreadCommand,
    ) -> Result<CommandPreparation, StoreError> {
        self.store.prepare_command(runner, stream, command).await
    }

    async fn store_event(
        &self,
        runner: &RunnerId,
        event: IncomingEvent,
    ) -> Result<StoreOutcome, StoreError> {
        self.arrivals.wait().await;
        self.store.store_event(runner, event).await
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn runner_concurrent_receipts_keep_both_streams_in_one_checkpoint() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let arrivals = Arc::new(Barrier::new(2));
    let one = StreamId::new("one").unwrap();
    let two = StreamId::new("two").unwrap();
    let (mut first, first_client) = attach(
        Arc::new(OverlappingStore {
            store: fixture.connect(),
            arrivals: arrivals.clone(),
        }),
        &fixture.runner,
        &one,
    )
    .await;
    let (mut second, second_client) = attach(
        Arc::new(OverlappingStore {
            store: fixture.connect(),
            arrivals,
        }),
        &fixture.runner,
        &two,
    )
    .await;
    send(first_client.as_ref(), &one, 1, BuiltinEvent::RunnerReady).await;
    send(second_client.as_ref(), &two, 1, BuiltinEvent::RunnerReady).await;
    let (first_event, second_event) = tokio::join!(first.next(), second.next());
    assert!(matches!(first_event, Some(Ok(Received::Event(_)))));
    assert!(matches!(second_event, Some(Ok(Received::Event(_)))));
    confirm(first_client.as_ref(), 1).await;
    confirm(second_client.as_ref(), 1).await;
    let restored = fixture.connect();
    for stream in [one, two] {
        let position = restored
            .load_stream(&fixture.runner, &stream)
            .await
            .unwrap();
        assert_eq!(position.confirmed_through, Some(PositiveCount::ONE));
        let receipts = fixture.receipts(&stream);
        assert_eq!(receipts.len(), 1);
        assert_eq!(receipts[0].event_number, PositiveCount::ONE);
    }
    assert_eq!(fixture.checkpoint_count(), 1);
}
