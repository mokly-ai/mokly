//! Member-only branch lists, exact session reads, and event windows.

use std::slice;

use mkc_auth::identity::Actor;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::Role;
use mkc_store_interface::agent_branch_list::AgentBranchRead;
use mkc_store_interface::agent_sessions::AgentSession;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Page, Payload, Reply};
use crate::platform::project_access::{ProjectAccess, ProjectReader};
use crate::viewer::cursor::{self, Key};

use super::credits::shows_credits;
use super::input::{EventQuery, ListQuery};
use super::service::ProjectMember;
use super::views::AgentSessionView;

impl ProjectMember<'_> {
    pub(super) fn get_branch(&self, queries: &mut dyn Queries, id: Uuid) -> Result<Reply> {
        let branch = branch_read(queries, self.project().id, id)?;
        Ok(Reply::ok(Payload::AgentBranch(branch.into())))
    }

    pub(super) fn list(
        &self,
        queries: &mut dyn Queries,
        reader: UserId,
        query: &ListQuery,
    ) -> Result<Reply> {
        let rows = queries
            .agent_sessions(
                self.project().id,
                &query.branch,
                query.after,
                query.limit as i64 + 1,
            )
            .context("read branch sessions")?;
        let page = cursor::page(rows, query.limit, &query.scope, |row| {
            Key::AgentSession(row.key())
        })?;
        let ids: Vec<Uuid> = page.items.iter().map(|row| row.start.id).collect();
        let hidden = queries
            .hidden_agent_session_tabs(reader, &ids)
            .context("read reader's hidden session tabs")?;
        let credits = self.session_credits(queries, reader, &page.items)?;
        Ok(Reply::ok(Payload::AgentSessions(Page {
            items: page
                .items
                .into_iter()
                .map(|row| {
                    let hidden = hidden.contains(&row.start.id);
                    let credits = credits.filter(|_| shows_credits(&row, reader));
                    AgentSessionView::new(row, hidden, credits)
                })
                .collect(),
            next_cursor: page.next_cursor,
        })))
    }

    pub(super) fn get(&self, queries: &mut dyn Queries, reader: UserId, id: Uuid) -> Result<Reply> {
        let row = session(queries, self.project().id, id)?;
        let hidden = queries
            .hidden_agent_session_tabs(reader, &[id])
            .context("read reader's hidden session tab")?
            .contains(&id);
        let credits = self.session_credits(queries, reader, slice::from_ref(&row))?;
        Ok(Reply::ok(Payload::AgentSession(AgentSessionView::new(
            row, hidden, credits,
        ))))
    }

    pub(super) fn events(
        &self,
        queries: &mut dyn Queries,
        id: Uuid,
        query: &EventQuery,
    ) -> Result<Reply> {
        session(queries, self.project().id, id)?;
        let mut events = queries
            .agent_session_events(id, query.after, query.limit as i64 + 1)
            .context("read agent session events")?;
        let next_cursor = if events.len() > query.limit {
            events.truncate(query.limit);
            events.last().map(|event| event.sequence.to_string())
        } else {
            None
        };
        Ok(Reply::ok(Payload::AgentSessionEvents(Page {
            items: events.into_iter().map(Into::into).collect(),
            next_cursor,
        })))
    }
}

/// Read a project and require member access, which includes reviewers.
pub(super) fn project_member(
    queries: &mut dyn Queries,
    project: ProjectId,
    actor: UserId,
) -> Result<(Project, Role)> {
    let access: &dyn ProjectAccess = &ProjectReader {
        actor: &Actor::User(actor),
    };
    let (project, role) = access.read(queries, project)?;
    Ok((project, role.ok_or(ApiError::NotFound)?))
}

/// Read a project's agent branch with the GitHub facts of its read.
pub(super) fn branch_read(
    queries: &mut dyn Queries,
    project: ProjectId,
    id: Uuid,
) -> Result<AgentBranchRead> {
    queries
        .agent_branch_read(project, id)
        .context("read project agent branch")?
        .ok_or(ApiError::NotFound)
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
