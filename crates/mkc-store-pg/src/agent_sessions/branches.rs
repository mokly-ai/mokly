//! Project-scoped agent branch insertion and reads.
//!
//! The single and paged reads join the project's linked repository in one statement:
//! the stored tip of the branch's name, and the chosen pull request whose
//! head is the branch and whose head and base repositories are the linked
//! repository. `github_pull_requests_head_ref` serves the pull request
//! lookup, and the primary key of `github_branches` serves the tip. The same
//! statement joins the branch's current sandbox record through the partial
//! unique index `agent_branch_sandboxes_current`; without one, the sandbox is
//! lost. It also joins that record's current link, the one that no exchange
//! replaced, through the partial unique index
//! `connect_links_current_sandbox_idx`.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bool, Bytea, Int4, Nullable, Text, Timestamptz};
use mkc_db::schema::agent_sessions::agent_branches;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::agent_branch_list::{
    AgentBranchKey, AgentBranchRead, BranchPullRequest, BranchSandboxLink,
};
use mkc_store_interface::agent_sandboxes::{BranchSandboxFact, BranchSandboxState};
use mkc_store_interface::agent_sessions::{AgentBranch, FirstSession, SessionActor};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use uuid::Uuid;

use crate::agent_sandboxes::columns;
use crate::connect_link::serve_state;
use crate::queries::PgQueries;

use super::row::InvalidRecord;

#[derive(Queryable, QueryableByName, Selectable)]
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

/// A branch row with the GitHub columns of its read.
#[derive(QueryableByName)]
struct ReadRow {
    #[diesel(embed)]
    branch: Row,
    #[diesel(sql_type = BigInt)]
    commits: i64,
    #[diesel(sql_type = Bool)]
    on_github: bool,
    #[diesel(sql_type = Nullable<BigInt>)]
    pull_number: Option<i64>,
    #[diesel(sql_type = Nullable<Bool>)]
    pull_open: Option<bool>,
    #[diesel(sql_type = Nullable<Bool>)]
    pull_merged: Option<bool>,
    #[diesel(sql_type = Nullable<Text>)]
    repository: Option<String>,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    sandbox_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<Text>)]
    sandbox_state: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    sandbox_setup: Option<String>,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    link_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<Bool>)]
    link_online: Option<bool>,
    #[diesel(sql_type = Nullable<Text>)]
    serve_state: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    serve_source: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    serve_version: Option<String>,
    #[diesel(sql_type = Nullable<Int4>)]
    serve_retry_seconds: Option<i32>,
}

impl ReadRow {
    fn dto(self) -> Result<AgentBranchRead> {
        let pull_request = match (
            self.pull_number,
            self.pull_open,
            self.pull_merged,
            self.repository,
        ) {
            (None, _, _, _) => None,
            (Some(number), Some(open), Some(merged), Some(repository)) => Some(BranchPullRequest {
                number,
                open,
                merged,
                repository,
            }),
            _ => return Err(Error::internal(InvalidRecord)),
        };
        let sandbox = match (self.sandbox_state, self.sandbox_setup) {
            (None, None) => BranchSandboxFact::Lost,
            (Some(state), Some(setup)) => match columns::state(&state)? {
                BranchSandboxState::Starting => {
                    BranchSandboxFact::Starting(columns::setup(&setup)?)
                }
                BranchSandboxState::Running => BranchSandboxFact::Running,
                BranchSandboxState::Paused => BranchSandboxFact::Paused,
                BranchSandboxState::Ended => return Err(Error::internal(InvalidRecord)),
            },
            _ => return Err(Error::internal(InvalidRecord)),
        };
        let sandbox_link = match (self.link_id, self.link_online) {
            (None, None) => None,
            (Some(id), Some(online)) => Some(BranchSandboxLink {
                id,
                online,
                serve: serve_state(
                    self.serve_state.as_deref(),
                    self.serve_source.as_deref(),
                    self.serve_version,
                    self.serve_retry_seconds,
                )?,
            }),
            _ => return Err(Error::internal(InvalidRecord)),
        };
        Ok(AgentBranchRead {
            branch: self.branch.into(),
            commits: self.commits,
            on_github: self.on_github,
            pull_request,
            sandbox_id: self.sandbox_id,
            sandbox,
            sandbox_link,
        })
    }
}

/// The title and the first message body of a branch's oldest session.
#[derive(QueryableByName)]
struct FirstSessionRow {
    #[diesel(sql_type = Nullable<Text>)]
    title: Option<String>,
    #[diesel(sql_type = Nullable<Bytea>)]
    body: Option<Vec<u8>>,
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

/// A single branch ID or a newest-first page in the project.
pub(super) enum Selection {
    Id(Uuid),
    Page {
        after: Option<AgentBranchKey>,
        limit: i64,
    },
}

/// Read the selection with the same GitHub and sandbox facts for each branch.
pub(super) fn read(
    queries: &mut PgQueries<'_>,
    project: ProjectId,
    selection: Selection,
) -> Result<Vec<AgentBranchRead>> {
    let (id, after, limit) = match selection {
        Selection::Id(id) => (Some(id), None, 1),
        Selection::Page { after, limit } => (None, after, limit),
    };
    diesel::sql_query(include_str!("branch_read.sql"))
        .bind::<sql_types::Uuid, _>(project.0)
        .bind::<Nullable<sql_types::Uuid>, _>(id)
        .bind::<Nullable<Timestamptz>, _>(after.map(|key| key.created_at))
        .bind::<Nullable<sql_types::Uuid>, _>(after.map(|key| key.id))
        .bind::<BigInt, _>(limit)
        .load::<ReadRow>(queries.connection)
        .context("read project agent branches with their GitHub and sandbox facts")?
        .into_iter()
        .map(ReadRow::dto)
        .collect()
}

pub(super) fn first_session(
    queries: &mut PgQueries<'_>,
    branch: Uuid,
) -> Result<Option<FirstSession>> {
    let row = diesel::sql_query(
        "SELECT s.title, m.body FROM agent_sessions s
         LEFT JOIN LATERAL (
             SELECT messages.body FROM agent_session_events e
             JOIN agent_session_messages messages
               ON messages.session_id = e.session_id AND messages.id = e.message_id
             WHERE e.session_id = s.id AND e.kind = 'message'
             ORDER BY e.sequence LIMIT 1
         ) m ON true
         WHERE s.agent_branch_id = $1
         ORDER BY s.created_at, s.id LIMIT 1",
    )
    .bind::<sql_types::Uuid, _>(branch)
    .get_result::<FirstSessionRow>(queries.connection)
    .optional()
    .context("read the first session of an agent branch")?;
    let Some(row) = row else {
        return Ok(None);
    };
    let message = match row.body {
        Some(body) => Some(String::from_utf8(body).context("decode first agent session message")?),
        None => None,
    };
    Ok(Some(FirstSession {
        title: row.title,
        message,
    }))
}
