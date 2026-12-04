//! Store and service outcomes of shared transaction work.

use internal_error::InternalError;
use unimock::{MockFn, Unimock, matching};

use crate::error::{Error, Result};

use super::{Decision, MissingOutcome, StoreMock, Transaction, TransactionError, run_transaction};

const CONTEXT: &str = "run test transaction";

#[derive(Debug, thiserror::Error, internal_error::ErrorContract)]
enum ServiceError {
    #[error("[mkc-store-interface/store_tests] refused with code {0}")]
    Refused(u8),
    #[error("[mkc-store-interface/store_tests] internal: {0:?}")]
    Internal(#[from] InternalError),
}

impl TransactionError for ServiceError {
    fn into_refusal(self) -> Result<Self> {
        match self {
            Self::Internal(source) => Err(Error::Internal(source)),
            refusal => Ok(refusal),
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-interface/store_tests] serialization failed")]
struct SerializationFailure;

#[test]
fn returns_the_value_from_the_attempt_that_commits() {
    let store = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers(&|_, work: &mut dyn Transaction| {
                let mut queries = Unimock::new(());
                for _ in 0..2 {
                    let decision = work.run(&mut queries);
                    assert!(matches!(decision, Ok(Decision::Commit)), "{decision:?}");
                }
                Ok(())
            })
            .once(),
    );
    let mut value = 40;
    let result = run_transaction(&store, CONTEXT, &mut |_| {
        value += 1;
        Ok::<_, ServiceError>(value)
    });
    assert!(matches!(result, Ok(42)), "{result:?}");
}

#[test]
fn rolls_back_and_returns_the_policy_refusal() {
    let store = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers(&|_, work: &mut dyn Transaction| {
                let decision = work.run(&mut Unimock::new(()));
                assert!(matches!(decision, Ok(Decision::Rollback)), "{decision:?}");
                Ok(())
            })
            .once(),
    );
    let result = run_transaction(&store, CONTEXT, &mut |_| {
        Err::<(), _>(ServiceError::Refused(7))
    });
    assert!(
        matches!(result, Err(ServiceError::Refused(7))),
        "{result:?}"
    );
}

#[test]
fn forwards_the_store_failure_with_its_source() {
    let store = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .answers(&|_, work: &mut dyn Transaction| {
                let attempt = work.run(&mut Unimock::new(()));
                assert!(
                    matches!(&attempt, Err(Error::Internal(source)) if source.source_ref().is::<SerializationFailure>()),
                    "{attempt:?}"
                );
                attempt.map(|_| ())
            })
            .once(),
    );
    let result = run_transaction(&store, CONTEXT, &mut |_| {
        Err::<(), _>(ServiceError::internal(SerializationFailure))
    });
    assert!(
        matches!(&result, Err(ServiceError::Internal(source))
            if source.source_chain().any(|error| error.is::<SerializationFailure>())
                && source.context_frames().first().is_some_and(|frame| frame.message() == CONTEXT)),
        "{result:?}"
    );
}

#[test]
fn reports_an_internal_failure_when_the_store_skips_the_callback() {
    let store = Unimock::new(
        StoreMock::transaction
            .some_call(matching!(_))
            .returns(Ok(())),
    );
    let result = run_transaction(&store, CONTEXT, &mut |_| Ok::<_, ServiceError>(()));
    assert!(
        matches!(&result, Err(ServiceError::Internal(source)) if source.source_ref().is::<MissingOutcome>()),
        "{result:?}"
    );
}
