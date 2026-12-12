//! A runner store bound to one sandbox record never reads or changes the runner rows of another.

use runner_receiver::protocol::events::BuiltinEvent;
use runner_receiver::protocol::ids::{StreamId, ThreadId, TurnId};
use runner_receiver::{Error, Received, StoreError, ThreadCommand};

use super::support::{Fixture, OTHER_SANDBOX, SANDBOX};
use super::transport::{attach, confirm, send};

#[tokio::test]
async fn a_runner_whose_row_belongs_to_another_sandbox_reads_as_new_and_fails_each_write() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let stream = StreamId::new("bound").unwrap();
    let (mut owner, client) = attach(fixture.bind(OTHER_SANDBOX), &fixture.runner, &stream).await;
    send(client.as_ref(), &stream, 1, BuiltinEvent::RunnerReady).await;
    assert!(matches!(owner.next().await, Some(Ok(Received::Event(_)))));
    confirm(client.as_ref(), 1).await;
    let owned = fixture.state_row();
    assert_eq!(
        owned.as_ref().map(|(sandbox, _)| *sandbox),
        Some(OTHER_SANDBOX)
    );

    let bound = fixture.bind(SANDBOX);
    let position = bound.load_stream(&fixture.runner, &stream).await.unwrap();
    assert_eq!(position.confirmed_through, None);
    let command = ThreadCommand {
        thread_id: ThreadId::new("thread").unwrap(),
        register_turn: Some(TurnId::new("turn").unwrap()),
        check_turn_only: false,
        notice_ids: Vec::new(),
    };
    assert_eq!(
        bound
            .prepare_command(&fixture.runner, &stream, &command)
            .await,
        Err(StoreError)
    );
    let (mut backend, client) = attach(bound, &fixture.runner, &stream).await;
    assert_eq!(backend.welcome().confirmed_through.get(), 0);
    send(client.as_ref(), &stream, 1, BuiltinEvent::RunnerReady).await;
    assert_eq!(
        backend.next().await.unwrap().err(),
        Some(Error::Store(StoreError))
    );

    assert_eq!(fixture.state_row(), owned);
    assert_eq!(fixture.checkpoint_count(), 1);
    let receipts = fixture.receipts(&stream);
    assert_eq!(
        receipts
            .iter()
            .map(|receipt| receipt.event_number.get())
            .collect::<Vec<_>>(),
        vec![1]
    );
}
