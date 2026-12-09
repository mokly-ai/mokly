//! One transaction attempt preserving query errors and caller-owned rollbacks.

use diesel::PgConnection;
use diesel::result::Error as DieselError;
use mkc_store_interface::error::{Error, Result};
use mkc_store_interface::store::Decision;

use crate::retry::Attempt;

/// The isolation level and the access mode of an attempt.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Mode {
    /// Serializable read-write: the writes of `Store::transaction`.
    Serializable,
    /// READ COMMITTED read-write: the runner store's writes, which lock each row before they read
    /// it.
    ReadCommitted,
    /// READ COMMITTED read-only: the reads of `Store::read`.
    ReadCommittedReadOnly,
}

/// One transaction in its `mode`. A `Decision::Rollback` commits nothing and is not an error; a
/// query error rolls back and is returned with its source intact.
pub(crate) struct DatabaseAttempt<'a> {
    pub(crate) connection: &'a mut PgConnection,
    pub(crate) work: &'a mut dyn FnMut(&mut PgConnection) -> Result<Decision>,
    pub(crate) mode: Mode,
}

impl Attempt for DatabaseAttempt<'_> {
    fn run(&mut self) -> Result<()> {
        let mut callback_error = None;
        let mut rejected = false;
        let transaction = self.connection.build_transaction();
        let mut transaction = match self.mode {
            Mode::Serializable => transaction.serializable(),
            Mode::ReadCommitted => transaction.read_committed(),
            Mode::ReadCommittedReadOnly => transaction.read_committed().read_only(),
        };
        let result =
            transaction.run::<_, DieselError, _>(|connection| match (self.work)(connection) {
                Ok(Decision::Commit) => Ok(()),
                Ok(Decision::Rollback) => {
                    rejected = true;
                    Err(DieselError::RollbackTransaction)
                }
                Err(error) => {
                    callback_error = Some(error);
                    Err(DieselError::RollbackTransaction)
                }
            });
        match (result, callback_error) {
            (Ok(()), _) => Ok(()),
            (_, Some(error)) => Err(error),
            (Err(DieselError::RollbackTransaction), None) if rejected => Ok(()),
            (Err(error), None) => Err(Error::internal_with(error, "commit platform transaction")),
        }
    }
}
