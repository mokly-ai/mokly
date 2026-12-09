//! Unpaused intervals of sandbox records: their opening and closing by the record writes, and
//! the meter's due list, lock and charge mark.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Nullable, Timestamptz};
use mkc_db::schema::agent_sandboxes::agent_sandbox_intervals;
use mkc_store_interface::agent_sandbox_intervals::{AgentSandboxIntervals, SandboxInterval};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

/// The columns of an interval with the workspace and the branch of its record.
const INTERVALS: &str = "SELECT i.id, i.sandbox_id, p.organization_id, s.agent_branch_id,
        i.started_at, i.ended_at, i.charged_until
    FROM agent_sandbox_intervals i
    JOIN agent_branch_sandboxes s ON s.id = i.sandbox_id
    JOIN projects p ON p.id = s.project_id";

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

/// Close the open interval of a record at `at`, never before the interval's start.
pub(super) fn close(queries: &mut PgQueries<'_>, sandbox: Uuid, at: DateTime<Utc>) -> Result<()> {
    diesel::sql_query(
        "UPDATE agent_sandbox_intervals SET ended_at = GREATEST($2, started_at)
         WHERE sandbox_id = $1 AND ended_at IS NULL",
    )
    .bind::<sql_types::Uuid, _>(sandbox)
    .bind::<Timestamptz, _>(at)
    .execute(queries.connection)
    .context("close a sandbox interval")?;
    Ok(())
}

impl AgentSandboxIntervals for PgQueries<'_> {
    fn due_agent_sandbox_intervals(
        &mut self,
        now: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<SandboxInterval>> {
        Ok(diesel::sql_query(INTERVALS)
            .sql(
                " WHERE (i.ended_at IS NULL OR i.charged_until < i.ended_at)
                    AND (i.ended_at IS NOT NULL OR i.charged_until + INTERVAL '1 second' <= $1)
                  ORDER BY i.charged_until, i.id LIMIT $2",
            )
            .bind::<Timestamptz, _>(now)
            .bind::<BigInt, _>(limit)
            .load::<IntervalRow>(self.connection)
            .context("read due sandbox intervals")?
            .into_iter()
            .map(Into::into)
            .collect())
    }

    fn lock_agent_sandbox_interval(&mut self, id: Uuid) -> Result<Option<SandboxInterval>> {
        Ok(diesel::sql_query(INTERVALS)
            .sql(" WHERE i.id = $1 FOR UPDATE OF i")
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
