//! Replica heartbeats and bulk updates for stale replicas and ended sandboxes.

use std::net::SocketAddr;

use chrono::{DateTime, Utc};
use diesel::dsl::sql;
use diesel::prelude::*;
use diesel::sql_types::{self, Bool, Text, Timestamptz};
use mkc_db::schema::connect::{connect_links, connect_replicas};
use mkc_store_interface::connect_replica::ConnectReplicas;
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::connect_sandbox::sandbox_ended;
use crate::connect_socket::greatest;
use crate::queries::PgQueries;

/// Insert or refresh a replica row, including the address used for screen requests.
pub(crate) const HEARTBEAT_UPSERT: &str = "INSERT INTO connect_replicas (id, heartbeat_at, address)
    VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE
    SET heartbeat_at = GREATEST(connect_replicas.heartbeat_at, EXCLUDED.heartbeat_at),
        address = EXCLUDED.address";

/// Whether an online link names the replica row of the enclosing query.
const ONLINE_LINK_OF_REPLICA: &str = "EXISTS (SELECT 1 FROM connect_links AS online_link
    WHERE online_link.replica_id = connect_replicas.id AND online_link.online)";

impl ConnectReplicas for PgQueries<'_> {
    fn heartbeat_connect_replica(
        &mut self,
        replica_id: Uuid,
        address: SocketAddr,
        now: DateTime<Utc>,
    ) -> Result<()> {
        diesel::sql_query(HEARTBEAT_UPSERT)
            .bind::<sql_types::Uuid, _>(replica_id)
            .bind::<Timestamptz, _>(now)
            .bind::<Text, _>(address.to_string())
            .execute(self.connection)
            .context("write connect replica heartbeat")?;
        Ok(())
    }

    /// Lock the stale heartbeat rows that an online link names before clearing
    /// links. A concurrent heartbeat can refresh the row before the sweep
    /// decides whether it is stale. A stale row that no online link names stays
    /// unlocked, so the rows of stopped replicas cost the sweep no lock.
    fn sweep_stale_connect_links(
        &mut self,
        stale_at_or_before: DateTime<Utc>,
        now: DateTime<Utc>,
    ) -> Result<Vec<Uuid>> {
        let stale_replicas = connect_replicas::table
            .filter(connect_replicas::heartbeat_at.le(stale_at_or_before))
            .filter(sql::<Bool>(ONLINE_LINK_OF_REPLICA))
            .order(connect_replicas::id)
            .select(connect_replicas::id.nullable())
            .for_share();
        diesel::update(
            connect_links::table
                .filter(connect_links::online)
                .filter(connect_links::replica_id.eq_any(stale_replicas)),
        )
        .set((
            connect_links::online.eq(false),
            connect_links::replica_id.eq(None::<Uuid>),
            connect_links::online_changed_at.eq(greatest(now, connect_links::online_changed_at)),
        ))
        .returning(connect_links::id)
        .get_results(self.connection)
        .context("sweep stale connect links")
    }

    fn end_sandbox_connect_links(&mut self, now: DateTime<Utc>) -> Result<Vec<Uuid>> {
        diesel::update(
            connect_links::table
                .filter(connect_links::ended_at.is_null())
                .filter(sql::<Bool>(sandbox_ended())),
        )
        .set(connect_links::ended_at.eq(now))
        .returning(connect_links::id)
        .get_results(self.connection)
        .context("end connect links of ended sandboxes")
    }
}
