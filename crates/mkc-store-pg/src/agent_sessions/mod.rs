//! Postgres queries for sessions and their log.

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_domain::ids::{OrganizationId, ProjectId, PublicationId, UserId};
use mkc_domain::values::Plan;
use mkc_store_interface::agent_sessions::{
    AgentSession, AgentSessions, RunningSessions, SessionEnd, SessionEvent, SessionEventKind,
    SessionKey, SessionPublication, SessionStart,
};
use mkc_store_interface::error::{ErrorResultExt, Result};
use uuid::Uuid;

use crate::queries::PgQueries;

use self::row::{Row, agent_column, end_cause_column};

mod admission;
mod events;
mod row;

impl AgentSessions for PgQueries<'_> {
    fn lock_agent_session_plan(&mut self, workspace: OrganizationId) -> Result<Option<Plan>> {
        admission::lock_plan(self, workspace)
    }

    fn agent_session_publication(
        &mut self,
        project: ProjectId,
        publication: PublicationId,
    ) -> Result<Option<SessionPublication>> {
        admission::publication(self, project, publication)
    }

    fn running_agent_sessions(
        &mut self,
        workspace: OrganizationId,
        reader: UserId,
    ) -> Result<RunningSessions> {
        admission::running(self, workspace, reader)
    }

    fn insert_agent_session(&mut self, start: &SessionStart) -> Result<AgentSession> {
        diesel::insert_into(agent_sessions::table)
            .values((
                agent_sessions::id.eq(start.id),
                agent_sessions::project_id.eq(start.project_id.0),
                agent_sessions::branch.eq(&start.branch),
                agent_sessions::start_commit.eq(&start.start_commit),
                agent_sessions::start_publication_id.eq(start.start_publication_id.0),
                agent_sessions::agent.eq(agent_column(start.agent)),
                agent_sessions::starter_id.eq(start.starter.id.0),
                agent_sessions::starter_name.eq(&start.starter.name),
                agent_sessions::created_at.eq(start.created_at),
            ))
            .returning(Row::as_returning())
            .get_result::<Row>(self.connection)
            .context("insert agent session")?
            .dto()
    }

    fn agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentSession>> {
        project_session(self.connection, project, id, false)
    }

    fn lock_agent_session(&mut self, project: ProjectId, id: Uuid) -> Result<Option<AgentSession>> {
        project_session(self.connection, project, id, true)
    }

    fn agent_sessions(
        &mut self,
        project: ProjectId,
        branch: &str,
        after: Option<SessionKey>,
        limit: i64,
    ) -> Result<Vec<AgentSession>> {
        let mut query = agent_sessions::table
            .filter(agent_sessions::project_id.eq(project.0))
            .filter(agent_sessions::branch.eq(branch))
            .order((agent_sessions::created_at.desc(), agent_sessions::id.desc()))
            .limit(limit)
            .select(Row::as_select())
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
            .load::<Row>(self.connection)
            .context("read branch agent sessions")?
            .into_iter()
            .map(Row::dto)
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

    fn append_agent_session_event(
        &mut self,
        id: Uuid,
        at: DateTime<Utc>,
        kind: &SessionEventKind,
    ) -> Result<SessionEvent> {
        events::append(self, id, at, kind)
    }

    fn finish_agent_session(&mut self, id: Uuid, end: &SessionEnd) -> Result<()> {
        let actor = end.actor.as_ref();
        diesel::update(
            agent_sessions::table
                .find(id)
                .filter(agent_sessions::ended_at.is_null()),
        )
        .set((
            agent_sessions::ended_at.eq(end.at),
            agent_sessions::end_cause.eq(end_cause_column(end.cause)),
            agent_sessions::ended_by_id.eq(actor.map(|actor| actor.id.0)),
            agent_sessions::ended_by_name.eq(actor.map(|actor| actor.name.as_str())),
        ))
        .returning(agent_sessions::id)
        .get_result::<Uuid>(self.connection)
        .context("finish agent session")?;
        Ok(())
    }
}

fn project_session(
    connection: &mut PgConnection,
    project: ProjectId,
    id: Uuid,
    lock: bool,
) -> Result<Option<AgentSession>> {
    let query = agent_sessions::table
        .find(id)
        .filter(agent_sessions::project_id.eq(project.0))
        .select(Row::as_select());
    let (row, operation) = if lock {
        (
            query.for_update().first::<Row>(connection),
            "lock project agent session",
        )
    } else {
        (query.first::<Row>(connection), "read project agent session")
    };
    row.optional().context(operation)?.map(Row::dto).transpose()
}
