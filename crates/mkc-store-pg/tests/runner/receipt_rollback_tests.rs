//! A failed receipt keeps the runner's committed position and can be replayed.

use diesel::connection::SimpleConnection;
use mokly_test_support::capture::Trace;
use runner_receiver::protocol::events::BuiltinEvent;
use runner_receiver::protocol::ids::StreamId;
use runner_receiver::protocol::wire::PositiveCount;
use runner_receiver::{Error, Received, StoreError};
use tokio::runtime::Builder;
use tracing::Level;

use super::support::Fixture;
use super::transport::{attach, confirm, send};

#[test]
fn failed_receipt_rolls_back_checkpoint_and_preserves_the_error_for_diagnostics() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let stream = StreamId::new("receipt-rollback").unwrap();
    let mut db = fixture.connection();
    db.batch_execute(
        "CREATE FUNCTION reject_runner_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
             RAISE EXCEPTION 'test runner receipt insert failure';
         END;
         $$;
         CREATE TRIGGER reject_runner_receipt
             BEFORE INSERT ON agent_runner_receipts FOR EACH ROW
             EXECUTE FUNCTION reject_runner_receipt();",
    )
    .unwrap();

    let trace = Trace::default();
    let runtime = Builder::new_current_thread().enable_all().build().unwrap();
    trace.in_scope(|| {
        runtime.block_on(async {
            let (mut backend, client) = attach(fixture.connect(), &fixture.runner, &stream).await;
            send(client.as_ref(), &stream, 1, BuiltinEvent::RunnerReady).await;
            assert_eq!(
                backend.next().await.unwrap().err(),
                Some(Error::Store(StoreError))
            );
        });
    });

    runtime.block_on(async {
        let reopened = fixture.connect();
        let position = reopened
            .load_stream(&fixture.runner, &stream)
            .await
            .unwrap();
        assert_eq!(
            (
                position.confirmed_through,
                fixture.checkpoint_count(),
                fixture.receipts(&stream).len(),
            ),
            (None, 0, 0)
        );

        db.batch_execute("DROP TRIGGER reject_runner_receipt ON agent_runner_receipts")
            .unwrap();
        let (mut backend, client) = attach(reopened.clone(), &fixture.runner, &stream).await;
        assert_eq!(backend.welcome().confirmed_through.get(), 0);
        send(client.as_ref(), &stream, 1, BuiltinEvent::RunnerReady).await;
        assert!(matches!(backend.next().await, Some(Ok(Received::Event(_)))));
        confirm(client.as_ref(), 1).await;
        let position = reopened
            .load_stream(&fixture.runner, &stream)
            .await
            .unwrap();
        assert_eq!(position.confirmed_through, Some(PositiveCount::ONE));
        let receipts = fixture.receipts(&stream);
        assert_eq!(receipts.len(), 1);
        assert_eq!(receipts[0].event_number, PositiveCount::ONE);
    });

    let errors: Vec<_> = trace
        .events()
        .into_iter()
        .filter(|event| event.level == Level::ERROR)
        .collect();
    assert_eq!(errors.len(), 1, "{errors:?}");
    let fields = &errors[0].fields;
    assert!(
        fields.iter().any(|(name, value)| {
            name == "operation" && value == r#""write runner checkpoint""#
        }),
        "{fields:?}"
    );
    assert!(
        fields.iter().any(|(name, value)| {
            name == "error"
                && value.contains("insert runner receipt")
                && value.contains("test runner receipt insert failure")
        }),
        "{fields:?}"
    );
}
