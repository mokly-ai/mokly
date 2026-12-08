//! Postgres queries for agent branches, sessions, their log, and hidden tabs.

use std::collections::HashSet;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::{agent_branches, agent_sessions};
use mkc_domain::ids::{OrganizationId, ProjectId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::agent_sessions::{
    AgentBranch, AgentBranchRead, AgentSession, AgentSessions, FirstSession, SessionEvent,
    SessionEventKind, SessionKey, SessionStart,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use self::row::Row;
pub(crate) use self::row::agent_column;

mod admission;
mod branches;
mod events;
mod row;
mod tabs;
mod titles;

impl AgentSessions for PgQueries<'_> {
    fn lock_agent_session_plan(&mut self, workspace: OrganizationId) -> Result<Option<Plan>> {
        admission::lock_plan(self, workspace)
    }

    fn insert_agent_branch(&mut self, branch: &AgentBranch) -> Result<bool> {
        branches::insert(self, branch)
    }

    fn agent_branch_name_exists(&mut self, project: ProjectId, name: &str) -> Result<bool> {
        branches::name_exists(self, project, name)
    }

    fn agent_branch(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentBranch>> {
        branches::get(self, project, id)
    }

    fn agent_branch_read(
        &mut self,
        project: ProjectId,
        id: Uuid,
    ) -> Result<Option<AgentBranchRead>> {
        branches::read(self, project, id)
    }

    fn first_agent_session(&mut self, branch: Uuid) -> Result<Option<FirstSession>> {
        branches::first_session(self, branch)
    }

    fn insert_agent_session(&mut self, start: &SessionStart) -> Result<()> {
        diesel::insert_into(agent_sessions::table)
            .values((
                agent_sessions::id.eq(start.id),
                agent_sessions::project_id.eq(start.project_id.0),
                agent_sessions::agent_branch_id.eq(start.agent_branch_id),
                agent_sessions::agent.eq(agent_column(start.agent)),
                agent_sessions::starter_id.eq(start.starter.id.0),
                agent_sessions::starter_name.eq(&start.starter.name),
                agent_sessions::created_at.eq(start.created_at),
            ))
            .execute(self.connection)
            .context("insert agent session")?;
        Ok(())
    }

    fn agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentSession>> {
        project_session(self.connection, project, id)
    }

    fn lock_agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentSession>> {
        let exists = agent_sessions::table
            .find(id)
            .filter(agent_sessions::project_id.eq(project.0))
            .select(agent_sessions::id)
            .for_update()
            .first::<Uuid>(self.connection)
            .optional()
            .context("lock project agent session")?;
        match exists {
            Some(_) => project_session(self.connection, project, id),
            None => Ok(None),
        }
    }

    fn agent_sessions(
        &mut self,
        project: ProjectId,
        branch: &str,
        after: Option<SessionKey>,
        limit: i64,
    ) -> Result<Vec<AgentSession>> {
        let mut query = agent_sessions::table
            .inner_join(
                agent_branches::table.on(agent_branches::id.eq(agent_sessions::agent_branch_id)),
            )
            .filter(agent_sessions::project_id.eq(project.0))
            .filter(agent_branches::name.eq(branch))
            .order((agent_sessions::created_at.desc(), agent_sessions::id.desc()))
            .limit(limit)
            .select((Row::as_select(), agent_branches::name))
            .into_boxed();
        if let Some(after) = after {
            query = query.filter(
                agent_sessions::created_at
                    .lt(after.created_at)
                    .or(agent_sessions::created_at
                        .eq(after.created_at)
                        .and(agent_sessions::id.lt(after.id))),
            );
        }
        query
            .load::<(Row, String)>(self.connection)
            .context("read branch agent sessions")?
            .into_iter()
            .map(|(row, branch)| row.dto(branch))
            .collect()
    }

    fn agent_session_events(
        &mut self,
        id: Uuid,
        after: i64,
        limit: i64,
    ) -> Result<Vec<SessionEvent>> {
        events::list(self, id, after, limit)
    }

    fn agent_session_can_stop(&mut self, id: Uuid) -> Result<bool> {
        events::can_stop(self, id)
    }

    fn claim_agent_session_title(
        &mut self,
        now: DateTime<Utc>,
        until: DateTime<Utc>,
    ) -> Result<Option<Uuid>> {
        titles::claim(self, now, until)
    }

    fn agent_session_first_message(&mut self, id: Uuid) -> Result<Option<String>> {
        titles::first_message(self, id)
    }

    fn set_agent_session_title(&mut self, id: Uuid, title: &str) -> Result<bool> {
        titles::set(self, id, title)
    }

    fn append_agent_session_event(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        kind: &SessionEventKind,
    ) -> Result<SessionEvent> {
        events::append(self, id, at, kind)
    }

    fn hide_agent_session_tab(
        &mut self,
        reader: UserId,
        session: Uuid,
        at: DateTime<Utc>,
    ) -> Result<()> {
        tabs::hide(self, reader, session, at)
    }

    fn show_agent_session_tab(&mut self, reader: UserId, session: Uuid) -> Result<()> {
        tabs::show(self, reader, session)
    }

    fn hidden_agent_session_tabs(
        &mut self,
        reader: UserId,
        sessions: &[Uuid],
    ) -> Result<HashSet<Uuid>> {
        tabs::hidden(self, reader, sessions)
    }
}

fn project_session(
    connection: &mut PgConnection,
    project: ProjectId,
    id: Uuid,
) -> Result<Option<AgentSession>> {
    agent_sessions::table
        .inner_join(
            agent_branches::table.on(agent_branches::id.eq(agent_sessions::agent_branch_id)),
        )
        .filter(agent_sessions::id.eq(id))
        .filter(agent_sessions::project_id.eq(project.0))
        .select((Row::as_select(), agent_branches::name))
        .first::<(Row, String)>(connection)
        .optional()
        .context("read project agent session")?
        .map(|(row, branch)| row.dto(branch))
        .transpose()
}
