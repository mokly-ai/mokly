//! The projects of one workspace, and its newest builds and publications across them.
//!
//! The rows carry references, heads, states and times only: no publication file, screen,
//! build log or sandbox reference. The publication statement takes the newest rows of
//! each project through the `(project_id, created_at DESC, id DESC)` history index before
//! it merges them.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Nullable, Text, Timestamptz};
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::operator::{WorkspaceBuild, WorkspaceProject, WorkspacePublication};
use uuid::Uuid;

use crate::publication_row::publication_state;
use crate::queries::PgQueries;

#[derive(QueryableByName)]
struct ProjectRow {
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = Text)]
    name: String,
    #[diesel(sql_type = Text)]
    repository: String,
    #[diesel(sql_type = Text)]
    visibility: String,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    last_published_at: Option<DateTime<Utc>>,
}

#[derive(QueryableByName)]
struct BuildRow {
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = Text)]
    branch: String,
    #[diesel(sql_type = Nullable<BigInt>)]
    pull_request: Option<i64>,
    #[diesel(sql_type = Text)]
    head_sha: String,
    #[diesel(sql_type = Text)]
    state: String,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
}

#[derive(QueryableByName)]
struct PublicationRow {
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    project_id: Uuid,
    #[diesel(sql_type = Nullable<Text>)]
    branch: Option<String>,
    #[diesel(sql_type = Nullable<BigInt>)]
    pull_request: Option<i64>,
    #[diesel(sql_type = Nullable<Text>)]
    head_sha: Option<String>,
    #[diesel(sql_type = Text)]
    state: String,
    #[diesel(sql_type = Timestamptz)]
    created_at: DateTime<Utc>,
}

impl PgQueries<'_> {
    /// The projects of a workspace with the time of each one's newest ready publication.
    pub(super) fn workspace_projects(
        &mut self,
        workspace: OrganizationId,
    ) -> Result<Vec<WorkspaceProject>> {
        let rows: Vec<ProjectRow> = diesel::sql_query(include_str!("projects.sql"))
            .bind::<diesel::sql_types::Uuid, _>(workspace.0)
            .load(self.connection)
            .context("read operator workspace projects")?;
        rows.into_iter()
            .map(|row| {
                Ok(WorkspaceProject {
                    id: row.id.into(),
                    name: row.name,
                    repository: row.repository,
                    visibility: row
                        .visibility
                        .parse()
                        .context("decode project visibility")?,
                    last_published_at: row.last_published_at,
                })
            })
            .collect()
    }

    /// The newest builds of a workspace's projects.
    pub(super) fn workspace_builds(
        &mut self,
        workspace: OrganizationId,
        limit: i64,
    ) -> Result<Vec<WorkspaceBuild>> {
        let rows: Vec<BuildRow> = diesel::sql_query(include_str!("builds.sql"))
            .bind::<diesel::sql_types::Uuid, _>(workspace.0)
            .bind::<BigInt, _>(limit.clamp(1, 100))
            .load(self.connection)
            .context("read operator workspace builds")?;
        rows.into_iter()
            .map(|row| {
                Ok(WorkspaceBuild {
                    id: row.id.into(),
                    project: row.project_id.into(),
                    branch: row.branch,
                    pull_request: row.pull_request,
                    head_sha: row.head_sha,
                    state: row.state.parse().context("decode operator build state")?,
                    created_at: row.created_at,
                })
            })
            .collect()
    }

    /// The newest publications in any state of a workspace's projects.
    pub(super) fn workspace_publications(
        &mut self,
        workspace: OrganizationId,
        limit: i64,
    ) -> Result<Vec<WorkspacePublication>> {
        let rows: Vec<PublicationRow> = diesel::sql_query(include_str!("publications.sql"))
            .bind::<diesel::sql_types::Uuid, _>(workspace.0)
            .bind::<BigInt, _>(limit.clamp(1, 100))
            .load(self.connection)
            .context("read operator workspace publications")?;
        rows.into_iter()
            .map(|row| {
                Ok(WorkspacePublication {
                    id: row.id.into(),
                    project: row.project_id.into(),
                    branch: row.branch,
                    pull_request: row.pull_request,
                    head_sha: row.head_sha,
                    state: publication_state(&row.state)?,
                    created_at: row.created_at,
                })
            })
            .collect()
    }
}
