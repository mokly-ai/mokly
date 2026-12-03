//! Pool runner connections and hold one lock across a receipt's retry attempts.

use std::result;

use diesel::prelude::*;
use diesel::r2d2::{self, ConnectionManager, ManageConnection, Pool};
use diesel::sql_types::{BigInt, Bool, Bytea};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};

use crate::connection::pool_builder;

pub(super) type RunnerPool = Pool<Manager>;

pub(super) struct Manager(ConnectionManager<PgConnection>);

pub(super) struct Connection {
    pub(super) db: PgConnection,
    lock_held: bool,
}

impl ManageConnection for Manager {
    type Connection = Connection;
    type Error = r2d2::Error;

    fn connect(&self) -> result::Result<Self::Connection, Self::Error> {
        Ok(Connection {
            db: self.0.connect()?,
            lock_held: false,
        })
    }

    fn is_valid(&self, connection: &mut Connection) -> result::Result<(), Self::Error> {
        self.0.is_valid(&mut connection.db)
    }

    fn has_broken(&self, connection: &mut Connection) -> bool {
        connection.lock_held || self.0.has_broken(&mut connection.db)
    }
}

#[derive(QueryableByName)]
struct LockKey {
    #[diesel(sql_type = BigInt)]
    key: i64,
}

#[derive(QueryableByName)]
struct Unlocked {
    #[diesel(sql_type = Bool)]
    released: bool,
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-store-pg/runner] missing runner advisory lock")]
struct MissingLock;

impl Connection {
    /// Keep the applied transition safe to reuse if commit requires a retry.
    pub(super) fn with_runner_lock<T>(
        &mut self,
        runner: &[u8],
        work: impl FnOnce(&mut PgConnection) -> Result<T>,
    ) -> Result<T> {
        let LockKey { key } = diesel::sql_query(
            "SELECT hashtextextended(current_schema() || ':mkc-runner:' || encode($1, 'hex'), 0) AS key",
        )
        .bind::<Bytea, _>(runner)
        .get_result::<LockKey>(&mut self.db)
        .context("derive runner advisory lock key")?;
        self.lock_held = true;
        diesel::sql_query("SELECT pg_advisory_lock($1)")
            .bind::<BigInt, _>(key)
            .execute(&mut self.db)
            .context("acquire runner advisory lock")?;
        let outcome = work(&mut self.db);
        let released = diesel::sql_query("SELECT pg_advisory_unlock($1) AS released")
            .bind::<BigInt, _>(key)
            .get_result::<Unlocked>(&mut self.db)
            .context("release runner advisory lock");
        self.lock_held = !matches!(released, Ok(Unlocked { released: true }));
        let value = outcome?;
        if !released?.released {
            return Err(Error::internal(MissingLock));
        }
        Ok(value)
    }
}

pub(super) fn open(database_url: &str) -> Result<RunnerPool> {
    let pool = pool_builder()
        .build(Manager(ConnectionManager::new(database_url)))
        .context("connect runner store")?;
    pool.get().context("connect runner store")?;
    Ok(pool)
}
