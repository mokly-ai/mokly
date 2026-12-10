//! Postgres deletes for expired codes, finished links and stale unnamed replicas.

use chrono::{DateTime, Utc};
use diesel::RunQueryDsl;
use diesel::sql_types::{BigInt, Timestamptz};
use mkc_store_interface::auth_prune::PruneBatch;
use mkc_store_interface::connect_retention::ConnectRetention;
use mkc_store_interface::error::{ErrorResultExt, Result};

use crate::auth_prune::configure_batch;
use crate::queries::PgQueries;

impl ConnectRetention for PgQueries<'_> {
    fn prune_connect_codes(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize> {
        let limit = configure_batch(self.connection, batch)?;
        diesel::sql_query(include_str!("connect_code_retention.sql"))
            .bind::<Timestamptz, _>(before)
            .bind::<BigInt, _>(limit)
            .execute(self.connection)
            .context("prune connect codes")
    }

    fn prune_connect_links(&mut self, before: DateTime<Utc>, batch: PruneBatch) -> Result<usize> {
        let limit = configure_batch(self.connection, batch)?;
        diesel::sql_query(include_str!("connect_link_retention.sql"))
            .bind::<Timestamptz, _>(before)
            .bind::<BigInt, _>(limit)
            .execute(self.connection)
            .context("prune connect links")
    }

    fn prune_connect_replicas(
        &mut self,
        before: DateTime<Utc>,
        batch: PruneBatch,
    ) -> Result<usize> {
        let limit = configure_batch(self.connection, batch)?;
        diesel::sql_query(include_str!("connect_replica_retention.sql"))
            .bind::<Timestamptz, _>(before)
            .bind::<BigInt, _>(limit)
            .execute(self.connection)
            .context("prune connect replicas")
    }
}
