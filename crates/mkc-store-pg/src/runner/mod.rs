//! Postgres storage for the runner receiver's checkpoints and receipts, bound to sandbox records.
//!
//! Each runner state row names the sandbox record of its runner. A store that `RunnerStores::bind`
//! returns reads and writes only the rows of its record: another record's row reads as no row,
//! and each write to a runner ID whose row belongs to another record fails with an internal error
//! and changes nothing.
//!
//! The stores share the pool of the platform store. A write runs in a READ COMMITTED read-write
//! transaction that locks the runner's state row with `SELECT ... FOR NO KEY UPDATE` before it
//! reads it. That lock permits the foreign key checks of the projector's cursor and child rows.
//! READ COMMITTED reads the newest row after the lock wait, so two writers of one runner, such as
//! a command preparation and an event, do not conflict, and no session lock is needed. A commit
//! that fails with a serialization or uniqueness error is retried with the backoff of the
//! platform store. A retry reuses the computed transition only while the locked state is the one
//! from which the transition was computed.
//! The first state row also writes the sandbox record before inserting the state row. This lets
//! a serializable finalizer detect a snapshot from before that runner was registered.
//!
//! The transaction that stores the first end of a turn also deletes the waiting runner commands
//! of that turn of the bound record.

use std::sync::Arc;

use runner_receiver::RunnerStore;
use uuid::Uuid;

mod projection;
mod projection_writes;
mod state;
pub(crate) mod store;

/// The runner stores of a process, each bound to one sandbox record.
#[unimock::unimock(api = RunnerStoresMock)]
pub trait RunnerStores: Send + Sync {
    /// The runner store of the runner channel of a link of sandbox record `sandbox`. It reads and
    /// writes only the runner state rows of that record.
    fn bind(&self, sandbox: Uuid) -> Arc<dyn RunnerStore>;
}
