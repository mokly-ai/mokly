//! The activity of unpaused records: whether each is busy and since when it is idle.
//!
//! A record is busy while it starts, while a turn of its branch runs, or while a message waits.
//! A turn runs while it has no end and its token has not expired.
//! Its idle time begins at the latest of its start or resume,
//! its newest reader report, the newest event of a session of its branch and the newest turn end
//! of its branch. The newest event of a session is the event at its last sequence.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Bool, Text, Timestamptz};
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_sandbox_jobs::SandboxCandidate;
use mkc_store_interface::agent_sandboxes::UnpausedSandbox;
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::columns;

/// The activity of one unpaused record; `$1` of the query is the time of the turn check.
const ACTIVITY: &str = include_str!("activity.sql");

#[derive(QueryableByName)]
struct ActivityRow {
    #[diesel(sql_type = sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    agent_branch_id: Uuid,
    #[diesel(sql_type = Text)]
    state: String,
    #[diesel(sql_type = sql_types::Uuid)]
    organization_id: Uuid,
    #[diesel(sql_type = Bool)]
    busy: bool,
    #[diesel(sql_type = Timestamptz)]
    idle_since: DateTime<Utc>,
    #[diesel(sql_type = sql_types::Uuid)]
    session_id: Uuid,
}

/// Lock the unpaused records of a workspace in ID order, with their activity at `now`.
pub(super) fn lock_unpaused(
    queries: &mut PgQueries<'_>,
    workspace: OrganizationId,
    now: DateTime<Utc>,
) -> Result<Vec<UnpausedSandbox>> {
    diesel::sql_query(ACTIVITY)
        .sql(" AND p.organization_id = $2 ORDER BY s.id FOR UPDATE OF s")
        .bind::<Timestamptz, _>(now)
        .bind::<sql_types::Uuid, _>(workspace.0)
        .load::<ActivityRow>(queries.connection)
        .context("lock the unpaused sandbox records of a workspace")?
        .into_iter()
        .map(|row| {
            Ok(UnpausedSandbox {
                id: row.id,
                project_id: row.project_id.into(),
                agent_branch_id: row.agent_branch_id,
                state: columns::state(&row.state)?,
                busy: row.busy,
                idle_since: row.idle_since,
                session_id: row.session_id,
            })
        })
        .collect()
}

/// List the unpaused records that are not busy at `now` and idle since at or before
/// `idle_since`, longest idle first.
pub(super) fn idle(
    queries: &mut PgQueries<'_>,
    now: DateTime<Utc>,
    idle_since: DateTime<Utc>,
) -> Result<Vec<SandboxCandidate>> {
    Ok(diesel::sql_query("SELECT * FROM (")
        .sql(ACTIVITY)
        .sql(
            ") activity WHERE NOT activity.busy AND activity.idle_since <= $2
             ORDER BY activity.idle_since, activity.id",
        )
        .bind::<Timestamptz, _>(now)
        .bind::<Timestamptz, _>(idle_since)
        .load::<ActivityRow>(queries.connection)
        .context("read idle sandbox records")?
        .into_iter()
        .map(|row| SandboxCandidate {
            id: row.id,
            workspace: row.organization_id.into(),
            project_id: row.project_id.into(),
            agent_branch_id: row.agent_branch_id,
        })
        .collect())
}
