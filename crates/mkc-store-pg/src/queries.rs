//! Borrowed transaction connection; never escapes its transaction.

use diesel::result::Error::RollbackTransaction;
use diesel::{Connection, PgConnection};
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::store::Queries;

use crate::retry::serialization_failure;

pub(crate) struct PgQueries<'a> {
    pub(crate) connection: &'a mut PgConnection,
}

impl Queries for PgQueries<'_> {
    fn savepoint(
        &mut self,
        work: &mut dyn FnMut(&mut dyn Queries) -> Result<()>,
    ) -> Result<Result<()>> {
        let mut outcome = Ok(());
        let result = self.connection.transaction(|connection| {
            outcome = work(&mut PgQueries { connection });
            if outcome.is_ok() {
                Ok(())
            } else {
                Err(RollbackTransaction)
            }
        });
        match result {
            Ok(()) | Err(RollbackTransaction) => match outcome {
                Err(error) if serialization_failure(&error) => Err(error),
                outcome => Ok(outcome),
            },
            Err(error) => Err(Error::internal_with(error, "execute query savepoint")),
        }
    }
}
