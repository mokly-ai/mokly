//! Workspace plan, running-session, and publication reads for session starts.

use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bool, Nullable, Text};
use mkc_db::schema::platform::organizations;
use mkc_domain::ids::{OrganizationId, ProjectId, PublicationId, UserId};
use mkc_domain::pull_request::PullRequestRepositories;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_sessions::{RunningSessions, SessionPublication};
use mkc_store_interface::error::{ErrorResultExt, Result};

use crate::publication_row::publication_state;
use crate::queries::PgQueries;

use super::row::Row;

#[derive(QueryableByName)]
struct PublicationRow {
    #[diesel(sql_type = Text)]
    state: String,
    #[diesel(sql_type = Nullable<Text>)]
    branch: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    head_sha: Option<String>,
    #[diesel(sql_type = Nullable<BigInt>)]
    bound_repository: Option<i64>,
    #[diesel(sql_type = Nullable<BigInt>)]
    head_repository_id: Option<i64>,
    #[diesel(sql_type = Nullable<BigInt>)]
    base_repository_id: Option<i64>,
}

#[derive(QueryableByName)]
struct RunningRow {
    #[diesel(embed)]
    session: Row,
    #[diesel(sql_type = Bool)]
    readable: bool,
}

pub(super) fn lock_plan(
    queries: &mut PgQueries<'_>,
    workspace: OrganizationId,
) -> Result<Option<Plan>> {
    organizations::table
        .find(workspace.0)
        .select(organizations::plan)
        .for_update()
        .first::<String>(queries.connection)
        .optional()
        .context("lock workspace and read its session plan")?
        .map(|plan| plan.parse().context("decode workspace session plan"))
        .transpose()
}

pub(super) fn publication(
    queries: &mut PgQueries<'_>,
    project: ProjectId,
    publication: PublicationId,
) -> Result<Option<SessionPublication>> {
    diesel::sql_query(
        "SELECT p.state, COALESCE(pr.head_ref, p.branch) AS branch, p.head_sha,
                CASE WHEN pr.number IS NOT NULL THEN r.github_id END AS bound_repository,
                pr.head_repository_id, pr.base_repository_id
         FROM publications p
         LEFT JOIN github_project_repositories binding ON binding.project_id = p.project_id
         LEFT JOIN github_repositories r ON r.id = binding.repository_id
         LEFT JOIN github_pull_requests pr ON pr.repository_id = r.id AND pr.number = p.pull_request
         WHERE p.project_id = $1 AND p.id = $2",
    )
    .bind::<sql_types::Uuid, _>(project.0)
    .bind::<sql_types::Uuid, _>(publication.0)
    .get_result::<PublicationRow>(queries.connection)
    .optional()
    .context("read starting publication and its pull request")?
    .map(|row| {
        Ok(SessionPublication {
            state: publication_state(&row.state)?,
            branch: row.branch,
            head_commit: row.head_sha,
            fork: row.bound_repository.is_some_and(|bound| {
                PullRequestRepositories {
                    bound,
                    head: row.head_repository_id,
                    base: row.base_repository_id,
                }
                .is_fork()
            }),
        })
    })
    .transpose()
}

pub(super) fn running(
    queries: &mut PgQueries<'_>,
    workspace: OrganizationId,
    reader: UserId,
) -> Result<RunningSessions> {
    let rows = diesel::sql_query(
        "SELECT s.*, (
            EXISTS (SELECT 1 FROM memberships m WHERE m.organization_id = $1 AND m.user_id = $2)
            OR EXISTS (SELECT 1 FROM project_grants g WHERE g.project_id = s.project_id AND g.user_id = $2)
         ) AS readable
         FROM agent_sessions s JOIN projects p ON p.id = s.project_id
         WHERE p.organization_id = $1 AND s.ended_at IS NULL
         ORDER BY s.created_at DESC, s.id DESC",
    )
    .bind::<sql_types::Uuid, _>(workspace.0)
    .bind::<sql_types::Uuid, _>(reader.0)
    .load::<RunningRow>(queries.connection)
    .context("count and read running workspace sessions")?;
    Ok(RunningSessions {
        count: rows.len(),
        readable: rows
            .into_iter()
            .filter(|row| row.readable)
            .map(|row| row.session.dto())
            .collect::<Result<_>>()?,
    })
}
