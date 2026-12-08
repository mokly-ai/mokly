//! Transactional admission and actions that extend the durable event log.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::agent_sessions::{AgentSession, SessionEventKind};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};

use super::service::ProjectMember;

impl ProjectMember<'_> {
    pub(super) fn send(
        &self,
        queries: &mut dyn Queries,
        starter: UserId,
        id: Uuid,
        at: DateTime<Utc>,
        kind: &SessionEventKind,
    ) -> Result<Reply> {
        let row = locked_session(queries, self.project().id, id)?;
        require_starter(&row, starter)?;
        self.require_sandbox_minutes(queries, at)?;
        let event = queries
            .append_agent_session_event(id, at, kind)
            .context("store agent session message")?;
        Ok(Reply::created(Payload::AgentSessionEvent(event.into())))
    }

    pub(super) fn stop(
        &self,
        queries: &mut dyn Queries,
        starter: UserId,
        id: Uuid,
        at: DateTime<Utc>,
        kind: &SessionEventKind,
    ) -> Result<Reply> {
        let row = locked_session(queries, self.project().id, id)?;
        require_starter(&row, starter)?;
        if queries
            .agent_session_can_stop(id)
            .context("check for a message to stop")?
        {
            queries
                .append_agent_session_event(id, at, kind)
                .context("record agent session stop")?;
        }
        Ok(Reply::empty())
    }
}

fn locked_session(queries: &mut dyn Queries, project: ProjectId, id: Uuid) -> Result<AgentSession> {
    queries
        .lock_agent_session(project, id)
        .context("lock agent session")?
        .ok_or(ApiError::NotFound)
}

fn require_starter(row: &AgentSession, actor: UserId) -> Result<()> {
    if row.start.starter.id == actor {
        Ok(())
    } else {
        Err(ApiError::PermissionDenied)
    }
}
