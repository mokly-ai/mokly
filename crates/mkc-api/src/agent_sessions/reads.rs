//! Member-only branch lists, exact session reads, and event windows.

use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::agent_sessions::AgentSession;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::api_transaction;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Page, Payload, Reply};
use crate::viewer::cursor::{self, Key};

use super::input::{EventQuery, ListQuery};
use super::service::{AgentSessionsService, member_access};
use super::views::AgentSessionEventPage;

impl AgentSessionsService {
    pub(super) fn list(
        &self,
        actor: UserId,
        project: ProjectId,
        query: ListQuery,
    ) -> Result<Reply> {
        let rows = api_transaction::run(
            self.store.as_ref(),
            true,
            "read branch sessions",
            |queries| {
                member_access(queries, project, actor)?;
                queries
                    .agent_sessions(project, &query.branch, query.after, query.limit as i64 + 1)
                    .context("read branch sessions")
            },
        )?;
        let page = cursor::page(rows, query.limit, &query.scope, |row| {
            Key::AgentSession(row.key())
        })?;
        Ok(Reply::ok(Payload::AgentSessions(Page {
            items: page.items.into_iter().map(Into::into).collect(),
            next_cursor: page.next_cursor,
        })))
    }

    pub(super) fn get(&self, actor: UserId, project: ProjectId, id: Uuid) -> Result<Reply> {
        let row =
            api_transaction::run(self.store.as_ref(), true, "read agent session", |queries| {
                member_access(queries, project, actor)?;
                session(queries, project, id)
            })?;
        Ok(Reply::ok(Payload::AgentSession(row.into())))
    }

    pub(super) fn events(
        &self,
        actor: UserId,
        project: ProjectId,
        id: Uuid,
        query: EventQuery,
    ) -> Result<Reply> {
        let mut events = api_transaction::run(
            self.store.as_ref(),
            true,
            "read agent session events",
            |queries| {
                member_access(queries, project, actor)?;
                session(queries, project, id)?;
                queries
                    .agent_session_events(id, query.after, query.limit as i64 + 1)
                    .context("read agent session events")
            },
        )?;
        let has_more = events.len() > query.limit;
        events.truncate(query.limit);
        let next_after = events.last().map_or(query.after, |event| event.sequence);
        Ok(Reply::ok(Payload::AgentSessionEvents(
            AgentSessionEventPage {
                items: events.into_iter().map(Into::into).collect(),
                next_after,
                has_more,
            },
        )))
    }
}

pub(super) fn session(
    queries: &mut dyn Queries,
    project: ProjectId,
    id: Uuid,
) -> Result<AgentSession> {
    queries
        .agent_session(project, id)
        .context("read project session")?
        .ok_or(ApiError::NotFound)
}
