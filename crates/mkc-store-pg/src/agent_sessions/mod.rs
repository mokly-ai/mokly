//! Postgres queries for agent branches, sessions, their log, and hidden tabs.

use std::collections::HashSet;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_domain::ids::{OrganizationId, ProjectId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::agent_branch_list::{AgentBranchKey, AgentBranchRead};
use mkc_store_interface::agent_sessions::{
    AgentBranch, AgentSession, AgentSessions, FirstSession, SessionEvent, SessionEventKind,
    SessionKey, SessionStart,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use self::reads::Selection;
pub(crate) use self::row::agent_column;

mod admission;
mod branches;
mod event_payloads;
mod events;
mod messages;
mod reads;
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
        Ok(branches::read(self, project, branches::Selection::Id(id))?.pop())
    }

    fn agent_branches(
        &mut self,
        project: ProjectId,
        after: Option<AgentBranchKey>,
        limit: i64,
    ) -> Result<Vec<AgentBranchRead>> {
        branches::read(self, project, branches::Selection::Page { after, limit })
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
        Ok(reads::read(self.connection, project, Selection::Id(id), 1)?.pop())
    }

    fn lock_agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<bool> {
        Ok(agent_sessions::table
            .find(id)
            .filter(agent_sessions::project_id.eq(project.0))
            .select(agent_sessions::id)
            .for_update()
            .first::<Uuid>(self.connection)
            .optional()
            .context("lock project agent session")?
            .is_some())
    }

    fn agent_sessions(
        &mut self,
        project: ProjectId,
        branch: &str,
        after: Option<SessionKey>,
        limit: i64,
    ) -> Result<Vec<AgentSession>> {
        reads::read(
            self.connection,
            project,
            Selection::Branch {
                name: branch,
                after,
            },
            limit,
        )
    }

    fn agent_session_events(
        &mut self,
        id: Uuid,
        after: i64,
        limit: i64,
    ) -> Result<Vec<SessionEvent>> {
        events::list(self, id, after, limit)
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
