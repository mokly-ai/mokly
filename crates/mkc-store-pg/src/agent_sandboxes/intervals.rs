//! Unpaused intervals of sandbox records: their opening and closing by the record writes, and
//! the meter's due list, lock and charge mark.
//!
//! Every query that reads the timeout end of an interval binds the provider timeout in seconds as
//! its first parameter.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::query_builder::SqlQuery;
use diesel::sql_types::{self, BigInt, Nullable, Timestamptz};
use mkc_db::schema::agent_sandboxes::agent_sandbox_intervals;
use mkc_store_interface::agent_sandbox_intervals::{AgentSandboxIntervals, SandboxInterval};
use mkc_store_interface::agent_sandboxes::PROVIDER_TIMEOUT_SECONDS;
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

/// The timeout end of the interval `i` of the record `s`: the later of the record's newest
/// renewal and the interval's start, plus the provider timeout that the query binds as `$1`.
const TIMEOUT_END: &str = "(GREATEST(s.renewed_at, i.started_at) + $1 * INTERVAL '1 second')";

/// The provider timeout in seconds, as the queries bind it.
fn timeout() -> i64 {
    i64::from(PROVIDER_TIMEOUT_SECONDS)
}

/// The columns of an interval with the workspace and the branch of its record, and its timeout
/// end.
fn intervals() -> SqlQuery {
    diesel::sql_query(
        "SELECT i.id, i.sandbox_id, p.organization_id, s.agent_branch_id,
            i.started_at, i.ended_at, i.charged_until, ",
    )
    .sql(TIMEOUT_END)
    .sql(
        " AS timeout_end
        FROM agent_sandbox_intervals i
        JOIN agent_branch_sandboxes s ON s.id = i.sandbox_id
        JOIN projects p ON p.id = s.project_id",
    )
}

#[derive(QueryableByName)]
struct IntervalRow {
    #[diesel(sql_type = sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    sandbox_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    organization_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    agent_branch_id: Uuid,
    #[diesel(sql_type = Timestamptz)]
    started_at: DateTime<Utc>,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    ended_at: Option<DateTime<Utc>>,
    #[diesel(sql_type = Timestamptz)]
    charged_until: DateTime<Utc>,
    #[diesel(sql_type = Timestamptz)]
    timeout_end: DateTime<Utc>,
}

impl From<IntervalRow> for SandboxInterval {
    fn from(row: IntervalRow) -> Self {
        Self {
            id: row.id,
            sandbox_id: row.sandbox_id,
            workspace: row.organization_id.into(),
            agent_branch_id: row.agent_branch_id,
            started_at: row.started_at,
            ended_at: row.ended_at,
            charged_until: row.charged_until,
            timeout_end: row.timeout_end,
        }
    }
}

/// Open an interval of a record at `at`, with its charge mark at its start.
pub(super) fn open(
    queries: &mut PgQueries<'_>,
    id: Uuid,
    sandbox: Uuid,
    at: DateTime<Utc>,
) -> Result<()> {
    diesel::insert_into(agent_sandbox_intervals::table)
        .values((
            agent_sandbox_intervals::id.eq(id),
            agent_sandbox_intervals::sandbox_id.eq(sandbox),
            agent_sandbox_intervals::started_at.eq(at),
            agent_sandbox_intervals::charged_until.eq(at),
        ))
        .execute(queries.connection)
        .context("open a sandbox interval")?;
    Ok(())
}

/// Close the open interval of a record at `at`, never before the interval's start and never
/// after its timeout end.
pub(super) fn close(queries: &mut PgQueries<'_>, sandbox: Uuid, at: DateTime<Utc>) -> Result<()> {
    diesel::sql_query(
        "UPDATE agent_sandbox_intervals i SET ended_at = LEAST(GREATEST($3, i.started_at), ",
    )
    .sql(TIMEOUT_END)
    .sql(
        ") FROM agent_branch_sandboxes s
             WHERE s.id = i.sandbox_id AND i.sandbox_id = $2 AND i.ended_at IS NULL",
    )
    .bind::<BigInt, _>(timeout())
    .bind::<sql_types::Uuid, _>(sandbox)
    .bind::<Timestamptz, _>(at)
    .execute(queries.connection)
    .context("close a sandbox interval")?;
    Ok(())
}

/// When the timeout end of a record's open interval is before `at`, close the interval at that
/// end and open the interval `id` at `at`: the provider paused the sandbox in between.
pub(super) fn reopen_after_timeout(
    queries: &mut PgQueries<'_>,
    sandbox: Uuid,
    id: Uuid,
    at: DateTime<Utc>,
) -> Result<()> {
    let closed = diesel::sql_query("UPDATE agent_sandbox_intervals i SET ended_at = ")
        .sql(TIMEOUT_END)
        .sql(
            " FROM agent_branch_sandboxes s
             WHERE s.id = i.sandbox_id AND i.sandbox_id = $2 AND i.ended_at IS NULL AND ",
        )
        .sql(TIMEOUT_END)
        .sql(" < $3")
        .bind::<BigInt, _>(timeout())
        .bind::<sql_types::Uuid, _>(sandbox)
        .bind::<Timestamptz, _>(at)
        .execute(queries.connection)
        .context("close a sandbox interval at its timeout end")?;
    if closed == 1 {
        open(queries, id, sandbox, at)?;
    }
    Ok(())
}

impl AgentSandboxIntervals for PgQueries<'_> {
    fn due_agent_sandbox_intervals(
        &mut self,
        now: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<SandboxInterval>> {
        Ok(intervals()
            .sql(
                " WHERE (i.ended_at IS NULL OR i.charged_until < i.ended_at)
                    AND (i.ended_at IS NOT NULL
                        OR i.charged_until + INTERVAL '1 second' <= LEAST($2, ",
            )
            .sql(TIMEOUT_END)
            .sql(")) ORDER BY i.charged_until, i.id LIMIT $3")
            .bind::<BigInt, _>(timeout())
            .bind::<Timestamptz, _>(now)
            .bind::<BigInt, _>(limit)
            .load::<IntervalRow>(self.connection)
            .context("read due sandbox intervals")?
            .into_iter()
            .map(Into::into)
            .collect())
    }

    fn lock_agent_sandbox_interval(&mut self, id: Uuid) -> Result<Option<SandboxInterval>> {
        Ok(intervals()
            .sql(" WHERE i.id = $2 FOR UPDATE OF i")
            .bind::<BigInt, _>(timeout())
            .bind::<sql_types::Uuid, _>(id)
            .get_result::<IntervalRow>(self.connection)
            .optional()
            .context("lock a sandbox interval")?
            .map(Into::into))
    }

    fn move_agent_sandbox_interval_charge(
        &mut self,
        id: Uuid,
        until: DateTime<Utc>,
    ) -> Result<bool> {
        let changed = diesel::update(
            agent_sandbox_intervals::table
                .find(id)
                .filter(agent_sandbox_intervals::charged_until.lt(until))
                .filter(
                    agent_sandbox_intervals::ended_at
                        .is_null()
                        .or(agent_sandbox_intervals::ended_at.ge(until)),
                ),
        )
        .set(agent_sandbox_intervals::charged_until.eq(until))
        .execute(self.connection)
        .context("move a sandbox interval's charge mark")?;
        Ok(changed == 1)
    }
}
