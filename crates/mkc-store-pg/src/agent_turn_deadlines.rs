//! Locate the unended turns that can require a stop or an API end.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, Timestamptz};
use mkc_store_interface::agent_turns::AgentTurnLocation;
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_turns::RunningRow;

const UNENDED: &str = "SELECT p.organization_id, s.agent_branch_id, t.started_at, t.expires_at,
       t.id, t.session_id, t.sandbox_id, t.stop_cause
    FROM agent_turns t
    JOIN agent_branch_sandboxes s ON s.id = t.sandbox_id
    JOIN projects p ON p.id = s.project_id
    WHERE t.ended_at IS NULL";

#[derive(QueryableByName)]
struct Row {
    #[diesel(sql_type = sql_types::Uuid)]
    organization_id: Uuid,
    #[diesel(sql_type = sql_types::Uuid)]
    agent_branch_id: Uuid,
    #[diesel(sql_type = Timestamptz)]
    started_at: DateTime<Utc>,
    #[diesel(sql_type = Timestamptz)]
    expires_at: DateTime<Utc>,
    #[diesel(embed)]
    turn: RunningRow,
}

impl Row {
    fn dto(self) -> Result<AgentTurnLocation> {
        Ok(AgentTurnLocation {
            workspace: self.organization_id.into(),
            branch: self.agent_branch_id,
            turn: self.turn.dto()?,
            started_at: self.started_at,
            expires_at: self.expires_at,
        })
    }
}

pub(super) fn locate(connection: &mut PgConnection, id: Uuid) -> Result<Option<AgentTurnLocation>> {
    diesel::sql_query(UNENDED)
        .sql(" AND t.id = $1")
        .bind::<sql_types::Uuid, _>(id)
        .get_result::<Row>(connection)
        .optional()
        .context("locate the unended agent turn")?
        .map(Row::dto)
        .transpose()
}

pub(super) fn due(
    connection: &mut PgConnection,
    started_by: DateTime<Utc>,
    at: DateTime<Utc>,
) -> Result<Vec<AgentTurnLocation>> {
    diesel::sql_query(UNENDED)
        .sql(" AND (t.expires_at <= $2 OR (t.started_at <= $1 AND t.stop_cause IS NULL)) ORDER BY t.id")
        .bind::<Timestamptz, _>(started_by)
        .bind::<Timestamptz, _>(at)
        .load::<Row>(connection)
        .context("read agent turns due for a stop or end")?
        .into_iter()
        .map(Row::dto)
        .collect()
}
