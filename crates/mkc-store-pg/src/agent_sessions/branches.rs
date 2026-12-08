//! Project-scoped agent branch insertion and reads.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_branches;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

#[derive(Queryable, Selectable)]
#[diesel(table_name = agent_branches)]
struct Row {
    id: Uuid,
    project_id: Uuid,
    name: String,
    start_branch: String,
    creator_id: Uuid,
    creator_name: String,
    created_at: DateTime<Utc>,
}

impl From<Row> for AgentBranch {
    fn from(row: Row) -> Self {
        Self {
            id: row.id,
            project_id: row.project_id.into(),
            name: row.name,
            start_branch: row.start_branch,
            creator: SessionActor {
                id: row.creator_id.into(),
                name: row.creator_name,
            },
            created_at: row.created_at,
        }
    }
}

pub(super) fn insert(queries: &mut PgQueries<'_>, branch: &AgentBranch) -> Result<bool> {
    let inserted = diesel::insert_into(agent_branches::table)
        .values((
            agent_branches::id.eq(branch.id),
            agent_branches::project_id.eq(branch.project_id.0),
            agent_branches::name.eq(&branch.name),
            agent_branches::start_branch.eq(&branch.start_branch),
            agent_branches::creator_id.eq(branch.creator.id.0),
            agent_branches::creator_name.eq(&branch.creator.name),
            agent_branches::created_at.eq(branch.created_at),
        ))
        .on_conflict((agent_branches::project_id, agent_branches::name))
        .do_nothing()
        .execute(queries.connection)
        .context("insert agent branch")?;
    Ok(inserted == 1)
}

pub(super) fn name_exists(
    queries: &mut PgQueries<'_>,
    project: ProjectId,
    name: &str,
) -> Result<bool> {
    diesel::select(diesel::dsl::exists(
        agent_branches::table
            .filter(agent_branches::project_id.eq(project.0))
            .filter(agent_branches::name.eq(name)),
    ))
    .get_result::<bool>(queries.connection)
    .context("check project agent branch name")
}

pub(super) fn get(
    queries: &mut PgQueries<'_>,
    project: ProjectId,
    id: Uuid,
) -> Result<Option<AgentBranch>> {
    Ok(agent_branches::table
        .find(id)
        .filter(agent_branches::project_id.eq(project.0))
        .select(Row::as_select())
        .first::<Row>(queries.connection)
        .optional()
        .context("read project agent branch")?
        .map(Into::into))
}
