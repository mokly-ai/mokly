//! Transactional admission and actions that extend the durable event log.

use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_domain::ids::{ProjectId, UserId};
use mkc_store_interface::agent_sessions::{AgentSession, SessionEventKind};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};

use super::reads::session;
use super::sandboxes::{MessageBranch, SandboxTrigger};
use super::service::ProjectMember;

impl ProjectMember<'_> {
    /// Record the starter's message in the sandbox step of its branch, so that a message to a
    /// branch whose sandbox is paused resumes it, and a message to a branch without a sandbox
    /// starts a new one.
    pub(super) fn send(
        &self,
        queries: &mut dyn Queries,
        starter: UserId,
        id: Uuid,
        at: DateTime<Utc>,
        kind: &SessionEventKind,
        runtime: &dyn Runtime,
    ) -> Result<Reply> {
        let row = session(queries, self.project().id, id)?;
        require_starter(&row, starter)?;
        self.lock_workspace(queries)?;
        self.require_sandbox_minutes(queries, at)?;
        let trigger = SandboxTrigger {
            reader: starter,
            session: id,
            at,
            runtime,
        };
        let branch = MessageBranch::Existing(row.start.agent_branch_id);
        let event = self.with_sandbox_step(queries, &trigger, branch, |queries| {
            locked_session(queries, self.project().id, id)?;
            queries
                .append_agent_session_event(id, at, kind)
                .context("store agent session message")
        })?;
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
