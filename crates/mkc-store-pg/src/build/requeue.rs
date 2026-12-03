//! Retry-neutral requeue under the ordered build and grant locks.

use diesel::prelude::*;
use diesel::sql_types::{Integer, Timestamptz, Uuid as SqlUuid};
use mkc_db::schema::build_output::{build_log_chunks, build_upload_grants};
use mkc_domain::ids::BuildId;
use mkc_store_interface::build_check::BuildChecks;
use mkc_store_interface::build_clock::BuildClock;
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(QueryableByName)]
struct ProjectLock {
    #[expect(dead_code, reason = "Diesel reads the locked project ID")]
    #[diesel(sql_type = SqlUuid)]
    id: Uuid,
}

#[derive(QueryableByName)]
struct StoppedAttempt {
    #[diesel(sql_type = Integer)]
    attempt: i32,
}

impl PgQueries<'_> {
    pub(super) fn requeue_stopped_attempt(
        &mut self,
        id: BuildId,
        lease: Uuid,
        clock: &dyn BuildClock,
    ) -> Result<bool> {
        let project = diesel::sql_query(
            "SELECT p.id FROM projects p JOIN builds b ON p.id = b.project_id
             WHERE b.id = $1 FOR KEY SHARE OF p",
        )
        .bind::<SqlUuid, _>(id.0)
        .get_result::<ProjectLock>(self.connection)
        .optional()
        .context("lock stopped build's project before its build")?;
        if project.is_none() {
            return Ok(false);
        }
        self.lock_lease_row(id)?;
        let at = clock.now();
        let stopped = diesel::sql_query(include_str!("requeue.sql"))
            .bind::<SqlUuid, _>(id.0)
            .bind::<SqlUuid, _>(lease)
            .bind::<Timestamptz, _>(at)
            .get_result::<StoppedAttempt>(self.connection)
            .optional()
            .context("requeue stopped build under its live lease")?;
        let Some(stopped) = stopped else {
            return Ok(false);
        };
        diesel::delete(
            build_upload_grants::table
                .filter(build_upload_grants::build_id.eq(id.0))
                .filter(build_upload_grants::attempt.eq(stopped.attempt))
                .filter(build_upload_grants::consumed_at.is_null()),
        )
        .execute(self.connection)
        .context("delete stopped build's unused upload grant")?;
        diesel::delete(build_log_chunks::table.filter(build_log_chunks::build_id.eq(id.0)))
            .execute(self.connection)
            .context("clear stopped build's log")?;
        self.bump_build_check(id, at)?;
        Ok(true)
    }
}
