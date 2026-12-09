//! The worker's minute and reconciler passes over sandbox records.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Timestamptz};
use mkc_db::schema::agent_sandboxes::agent_branch_sandboxes;
use mkc_store_interface::agent_sandbox_jobs::{SandboxCandidate, SandboxRenewal};
use mkc_store_interface::agent_sandboxes::BranchSandbox;
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use super::intervals;
use super::records::{UNPAUSED, later};
use super::row::Row;

/// The record columns of a candidate, with the workspace of its project.
const CANDIDATES: &str = "SELECT s.id, p.organization_id, s.project_id, s.agent_branch_id
    FROM agent_branch_sandboxes s
    JOIN projects p ON p.id = s.project_id";

#[derive(QueryableByName)]
struct CandidateRow {
    #[diesel(sql_type = sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    organization_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    agent_branch_id: Uuid,
}

impl From<CandidateRow> for SandboxCandidate {
    fn from(row: CandidateRow) -> Self {
        Self {
            id: row.id,
            workspace: row.organization_id.into(),
            project_id: row.project_id.into(),
            agent_branch_id: row.agent_branch_id,
        }
    }
}

fn candidates(
    queries: &mut PgQueries<'_>,
    filter: &str,
    cutoff: DateTime<Utc>,
    context: &'static str,
) -> Result<Vec<SandboxCandidate>> {
    Ok(diesel::sql_query(CANDIDATES)
        .sql(filter)
        .sql(" ORDER BY s.id")
        .bind::<Timestamptz, _>(cutoff)
        .load::<CandidateRow>(queries.connection)
        .context(context)?
        .into_iter()
        .map(Into::into)
        .collect())
}

/// Read the record of a sandbox ID, an ended record included.
pub(super) fn record(queries: &mut PgQueries<'_>, id: Uuid) -> Result<Option<BranchSandbox>> {
    agent_branch_sandboxes::table
        .find(id)
        .select(Row::as_select())
        .first::<Row>(queries.connection)
        .optional()
        .context("read a sandbox record")?
        .map(Row::dto)
        .transpose()
}

/// List the `running` records whose current link went offline at or before `cutoff`.
pub(super) fn offline(
    queries: &mut PgQueries<'_>,
    cutoff: DateTime<Utc>,
) -> Result<Vec<SandboxCandidate>> {
    candidates(
        queries,
        " JOIN connect_links l ON l.sandbox_id = s.id AND l.replaced_at IS NULL
          WHERE s.state = 'running' AND NOT l.online AND l.online_changed_at <= $1",
        cutoff,
        "read running sandbox records with an offline link",
    )
}

/// List the unpaused records with a provider reference and no renewal after `cutoff`.
pub(super) fn renewals_due(
    queries: &mut PgQueries<'_>,
    cutoff: DateTime<Utc>,
) -> Result<Vec<SandboxRenewal>> {
    Ok(agent_branch_sandboxes::table
        .filter(agent_branch_sandboxes::state.eq_any(UNPAUSED))
        .filter(
            agent_branch_sandboxes::renewed_at
                .is_null()
                .or(agent_branch_sandboxes::renewed_at.le(cutoff)),
        )
        .filter(agent_branch_sandboxes::provider_ref.is_not_null())
        .order(agent_branch_sandboxes::id)
        .select((
            agent_branch_sandboxes::id,
            agent_branch_sandboxes::provider_ref.assume_not_null(),
        ))
        .load::<(Uuid, String)>(queries.connection)
        .context("read sandbox timeouts due for renewal")?
        .into_iter()
        .map(|(id, provider_ref)| SandboxRenewal { id, provider_ref })
        .collect())
}

/// Record a renewal of an unpaused record's provider timeout, never moving the time back. The
/// record lock comes before the interval writes, as the lock order asks, and a renewal after the
/// timeout end of the open interval starts the interval `interval`.
pub(super) fn record_renewal(
    queries: &mut PgQueries<'_>,
    id: Uuid,
    at: DateTime<Utc>,
    interval: Uuid,
) -> Result<bool> {
    let locked = agent_branch_sandboxes::table
        .find(id)
        .filter(agent_branch_sandboxes::state.eq_any(UNPAUSED))
        .select(agent_branch_sandboxes::id)
        .for_update()
        .first::<Uuid>(queries.connection)
        .optional()
        .context("lock an unpaused sandbox record for a renewal")?;
    if locked.is_none() {
        return Ok(false);
    }
    intervals::reopen_after_timeout(queries, id, interval, at)?;
    diesel::update(agent_branch_sandboxes::table.find(id))
        .set(agent_branch_sandboxes::renewed_at.eq(later(agent_branch_sandboxes::renewed_at, at)))
        .execute(queries.connection)
        .context("record a sandbox timeout renewal")?;
    Ok(true)
}

/// Whether a record with this ID has not ended and was made by the create operation `operation`.
pub(super) fn held(queries: &mut PgQueries<'_>, id: Uuid, operation: Uuid) -> Result<bool> {
    diesel::select(diesel::dsl::exists(
        agent_branch_sandboxes::table
            .find(id)
            .filter(agent_branch_sandboxes::operation_id.eq(operation))
            .filter(agent_branch_sandboxes::state.ne("ended")),
    ))
    .get_result::<bool>(queries.connection)
    .context("check that a sandbox record holds a provider sandbox")
}
