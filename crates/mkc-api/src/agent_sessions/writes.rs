//! Transactional admission and actions that extend the durable event log.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::agent_sessions::{
    AgentSession, SessionActor, SessionEnd, SessionEventKind, SessionStart,
};
use mkc_store_interface::publication::PublicationState;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::error_data::PlanRequired;
use crate::payload::{Payload, Reply};

use super::input::StartAgentSession;
use super::reads::session;
use super::service::ProjectMember;

impl ProjectMember {
    pub(super) fn start(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        input: &StartAgentSession,
        id: Uuid,
        created_at: DateTime<Utc>,
    ) -> Result<Reply> {
        if self.role() < Role::Member {
            return Err(ApiError::PermissionDenied);
        }
        let project = self.project();
        let publication = queries
            .agent_session_publication(project.id, input.publication_id)
            .context("read starting publication")?
            .ok_or(ApiError::NotFound)?;
        let (PublicationState::Ready, Some(branch), Some(start_commit)) = (
            publication.state,
            publication.branch,
            publication.head_commit,
        ) else {
            return Err(ApiError::ValidationFailed);
        };
        let plan = queries
            .lock_agent_session_plan(project.organization_id)
            .context("read workspace session plan")?
            .ok_or(ApiError::NotFound)?;
        if project.visibility == Visibility::Private && plan == Plan::Free {
            return Err(ApiError::PlanRequired(PlanRequired {
                required_plan: Plan::Team,
                feature: "private-projects".to_owned(),
            }));
        }
        let _running = queries
            .running_agent_sessions(project.organization_id, actor.id)
            .context("read running workspace sessions")?;
        // Apply the fork and workspace limit refusals here when their REST codes are defined.
        let _fork = publication.fork;
        let row = queries
            .insert_agent_session(&SessionStart {
                id,
                project_id: project.id,
                branch,
                start_commit,
                start_publication_id: input.publication_id,
                agent: input.agent,
                starter: actor.clone(),
                created_at,
            })
            .context("store new agent session")?;
        Ok(Reply::created(Payload::AgentSession(row.into())))
    }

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
        // Apply the ended-session refusal here when its REST code is defined.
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
        if row.end.is_none()
            && queries
                .agent_session_can_stop(id)
                .context("check for a message to stop")?
        {
            queries
                .append_agent_session_event(id, at, kind)
                .context("record agent session stop")?;
        }
        Ok(Reply::empty())
    }

    pub(super) fn end(
        &self,
        queries: &mut dyn Queries,
        user: UserId,
        id: Uuid,
        end: &SessionEnd,
    ) -> Result<Reply> {
        let project = self.project().id;
        let row = locked_session(queries, project, id)?;
        if !self.role().can_admin() {
            require_starter(&row, user)?;
        }
        if row.end.is_some() {
            return Ok(Reply::ok(Payload::AgentSession(row.into())));
        }
        queries
            .finish_agent_session(id, end)
            .context("update ended agent session")?;
        let kind = SessionEventKind::End {
            actor: end.actor.clone(),
            cause: end.cause,
        };
        queries
            .append_agent_session_event(id, end.at, &kind)
            .context("record agent session end")?;
        let row = session(queries, project, id)?;
        Ok(Reply::ok(Payload::AgentSession(row.into())))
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
