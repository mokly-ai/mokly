//! An end by Mokly whose serializable snapshot is older than a runner's first checkpoint fails
//! when it locks the receipt runners of the record, and its retry finds that runner.

use diesel::result::{self, DatabaseErrorKind};
use mkc_store_interface::agent_receipt_projection::ReceiptRunner;
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::store::Callback;
use runner_receiver::protocol::ids::{StreamId, ThreadId, TurnId};
use runner_receiver::{CommandPreparation, ThreadCommand};
use tokio::runtime::Builder;

use super::support::{Fixture, SANDBOX, WORKSPACE};

/// What one attempt of the transaction got from the lock of the receipt runners.
#[derive(Debug, PartialEq)]
enum Attempt {
    /// The runners that the attempt locked.
    Locked(Vec<ReceiptRunner>),
    /// The attempt failed with a serialization error.
    SerializationFailure,
    /// The attempt failed with another error.
    Failed,
}

#[test]
fn a_snapshot_older_than_a_first_checkpoint_retries_and_locks_the_new_runner() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let runtime = Builder::new_current_thread().enable_all().build().unwrap();
    let runner = fixture.connect();
    let stream = StreamId::new("first-checkpoint").unwrap();
    let command = ThreadCommand {
        thread_id: ThreadId::new("thread").unwrap(),
        register_turn: Some(TurnId::new("turn").unwrap()),
        check_turn_only: false,
        notice_ids: Vec::new(),
    };
    let mut prepared = None;
    let mut attempts = Vec::new();

    let outcome = fixture.store.transaction(&mut Callback(&mut |queries| {
        queries.lock_agent_session_plan(WORKSPACE)?;
        if prepared.is_none() {
            let first = runner.prepare_command(&fixture.runner, &stream, &command);
            prepared = Some(runtime.block_on(first));
        }
        let locked = queries.lock_sandbox_receipt_runners(&[SANDBOX]);
        attempts.push(attempt(&locked));
        locked.map(|_| ())
    }));

    outcome.unwrap();
    let ready = CommandPreparation::Ready {
        read_notice_ids: Default::default(),
    };
    assert_eq!(prepared, Some(Ok(ready)), "the runner's first checkpoint");
    let new_runner = ReceiptRunner {
        id: fixture.runner.as_str().as_bytes().to_vec(),
        sandbox_id: SANDBOX,
    };
    assert_eq!(
        attempts,
        [
            Attempt::SerializationFailure,
            Attempt::Locked(vec![new_runner])
        ],
        "each attempt, the first with a snapshot older than the checkpoint"
    );
}

fn attempt(locked: &Result<Vec<ReceiptRunner>>) -> Attempt {
    match locked {
        Ok(runners) => Attempt::Locked(runners.clone()),
        Err(Error::Internal(error))
            if error.source_chain().any(|source| {
                matches!(
                    source.downcast_ref::<result::Error>(),
                    Some(result::Error::DatabaseError(
                        DatabaseErrorKind::SerializationFailure,
                        _
                    ))
                )
            }) =>
        {
            Attempt::SerializationFailure
        }
        Err(_) => Attempt::Failed,
    }
}
