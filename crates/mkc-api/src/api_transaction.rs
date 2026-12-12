//! Keep typed API policy outcomes through transactional retries.

use mkc_store_interface::error;
use mkc_store_interface::store::{Decision, Queries, Store, Transaction};

use crate::error::{ApiError, ApiErrorResultExt, Result};

struct Work<'a, T> {
    operation: &'a mut dyn FnMut(&mut dyn Queries) -> Result<T>,
    outcome: Option<Result<T>>,
}

impl<T> Transaction for Work<'_, T> {
    fn run(&mut self, queries: &mut dyn Queries) -> error::Result<Decision> {
        self.outcome = None;
        let outcome = (self.operation)(queries);
        let decision = match &outcome {
            Ok(_) => Decision::Commit,
            Err(_) => Decision::Rollback,
        };
        if let Err(ApiError::Internal(source)) = outcome {
            return Err(error::Error::Internal(source));
        }
        self.outcome = Some(outcome);
        Ok(decision)
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/api_transaction] missing transaction outcome")]
struct MissingOutcome;

/// Return the result from the last transaction attempt once the store has completed it.
pub(crate) fn run<T>(
    store: &dyn Store,
    read_only: bool,
    context: &'static str,
    mut operation: impl FnMut(&mut dyn Queries) -> Result<T>,
) -> Result<T> {
    let mut work = Work {
        operation: &mut operation,
        outcome: None,
    };
    if read_only {
        store.read(&mut work).context(context)?;
    } else {
        store.transaction(&mut work).context(context)?;
    }
    work.outcome
        .ok_or_else(|| ApiError::internal(MissingOutcome))?
}
