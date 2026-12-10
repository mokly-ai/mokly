//! Connect replica heartbeat and link sweeper queries.

use std::net::SocketAddr;
use std::time::Duration;

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::error::Result;

/// Default time after which a replica without a heartbeat is stale.
pub const REPLICA_STALE_AFTER: Duration = Duration::from_secs(90);

/// Queries run by each connect listener's maintenance loop.
#[unimock::unimock(api = ConnectReplicasMock)]
pub trait ConnectReplicas {
    /// Write the heartbeat and internal address of one replica.
    fn heartbeat_connect_replica(
        &mut self,
        replica_id: Uuid,
        address: SocketAddr,
        now: DateTime<Utc>,
    ) -> Result<()>;
    /// Mark offline links of replicas at or before the heartbeat cutoff.
    fn sweep_stale_connect_links(
        &mut self,
        stale_at_or_before: DateTime<Utc>,
        now: DateTime<Utc>,
    ) -> Result<Vec<Uuid>>;
    /// Set the end time on links whose sandbox ended.
    fn end_sandbox_connect_links(&mut self, now: DateTime<Utc>) -> Result<Vec<Uuid>>;
}
