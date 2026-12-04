//! Bounded deletes for connect records past their retention window.

use chrono::{DateTime, Utc};

use crate::auth_prune::PruneBatch;
use crate::error::Result;

/// Connect retention queries within the caller's transaction.
#[unimock::unimock(api = ConnectRetentionMock)]
pub trait ConnectRetention {
    /// Delete up to the batch limit of codes that expired at or before the cutoff, including used codes.
    fn prune_connect_codes(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize>;

    /// Delete up to the batch limit of links replaced or ended at or before the cutoff.
    fn prune_connect_links(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize>;

    /// Delete up to the batch limit of replicas with a heartbeat at or before the cutoff and no link reference.
    fn prune_connect_replicas(&mut self, before: DateTime<Utc>, batch: PruneBatch)
    -> Result<usize>;
}
