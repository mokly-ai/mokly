//! Keep policy rollbacks separate from retryable store failures.

use mkc_store_interface::error;
use mkc_store_interface::store::{Decision, Queries, Transaction};

use super::error::{Error, ErrorResultExt, Result};
use super::service::ConnectService;

struct Work<'a, T> {
    operation: &'a mut dyn FnMut(&mut dyn Queries) -> Result<T>,
    outcome: Option<Result<T>>,
}

impl<T> Transaction for Work<'_, T> {
    fn run(&mut self, queries: &mut dyn Queries) -> error::Result<Decision> {
        self.outcome = None;
        match (self.operation)(queries) {
            Err(Error::Internal(source)) => Err(error::Error::Internal(source)),
            outcome => {
                let decision = if outcome.is_ok() {
                    Decision::Commit
                } else {
                    Decision::Rollback
                };
                self.outcome = Some(outcome);
                Ok(decision)
            }
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/connect/transaction] store returned without a connect outcome")]
struct MissingOutcome;

impl ConnectService {
    pub(super) fn transact<T>(
        &self,
        operation: &mut dyn FnMut(&mut dyn Queries) -> Result<T>,
    ) -> Result<T> {
        let mut work = Work {
            operation,
            outcome: None,
        };
        self.store
            .transaction(&mut work)
            .context("run connect transaction")?;
        work.outcome
            .ok_or_else(|| Error::internal(MissingOutcome))?
    }
}
