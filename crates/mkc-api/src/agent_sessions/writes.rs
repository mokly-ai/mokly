//! Transactional admission and actions that extend the durable event log.

use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::{Plan, Role, Visibility};
use mkc_store_interface::agent_sessions::{
    AgentSession, SessionActor, SessionEnd, SessionEndCause, SessionEventKind, SessionStart,
};
use mkc_store_interface::publication::PublicationState;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::api_transaction;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::error_data::PlanRequired;
use crate::payload::{Payload, Reply};

use super::input::{SendAgentSessionMessage, StartAgentSession};
use super::reads::session;
use super::service::{AgentSessionsService, member_access};

impl AgentSessionsService {
    pub(super) fn start(
        &self,
        actor: SessionActor,
        project: ProjectId,
        input: StartAgentSession,
    ) -> Result<Reply> {
        let id = self.runtime.id();
        let created_at = self.runtime.now();
        let row = api_transaction::run(
            self.store.as_ref(),
            false,
            "start agent session",
            |queries| {
                let (project, role) = member_access(queries, project, actor.id)?;
                if role < Role::Member {
                    return Err(ApiError::PermissionDenied);
                }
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
                queries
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
                    .context("store new agent session")
            },
        )?;
        Ok(Reply::created(Payload::AgentSession(row.into())))
    }

    pub(super) fn send(
        &self,
        actor: SessionActor,
        project: ProjectId,
        id: Uuid,
        input: SendAgentSessionMessage,
    ) -> Result<Reply> {
        let at = self.runtime.now();
        let starter = actor.id;
        let kind = SessionEventKind::Message {
            actor,
            message_id: self.runtime.id(),
            body: input.body,
        };
        let event = api_transaction::run(
            self.store.as_ref(),
            false,
            "send agent session message",
            |queries| {
                member_access(queries, project, starter)?;
                let row = locked_session(queries, project, id)?;
                require_starter(&row, starter)?;
                // Apply the ended-session refusal here when its REST code is defined.
                queries
                    .append_agent_session_event(id, at, &kind)
                    .context("store agent session message")
            },
        )?;
        Ok(Reply::created(Payload::AgentSessionEvent(event.into())))
    }

    pub(super) fn stop(&self, actor: SessionActor, project: ProjectId, id: Uuid) -> Result<Reply> {
        let at = self.runtime.now();
        let starter = actor.id;
        let kind = SessionEventKind::Stop { actor };
        api_transaction::run(
            self.store.as_ref(),
            false,
            "stop agent session turn",
            |queries| {
                member_access(queries, project, starter)?;
                let row = locked_session(queries, project, id)?;
                require_starter(&row, starter)?;
                if row.end.is_none()
                    && queries
                        .agent_session_can_stop(id)
                        .context("check for a message to stop")?
                {
                    queries
                        .append_agent_session_event(id, at, &kind)
                        .context("record agent session stop")?;
                }
                Ok(())
            },
        )?;
        Ok(Reply::empty())
    }

    pub(super) fn end(&self, actor: SessionActor, project: ProjectId, id: Uuid) -> Result<Reply> {
        let user = actor.id;
        let at = self.runtime.now();
        let cause = SessionEndCause::Member;
        let end = SessionEnd {
            at,
            cause,
            actor: Some(actor.clone()),
        };
        let kind = SessionEventKind::End {
            actor: Some(actor),
            cause,
        };
        let row =
            api_transaction::run(self.store.as_ref(), false, "end agent session", |queries| {
                let (_, role) = member_access(queries, project, user)?;
                let row = locked_session(queries, project, id)?;
                if !role.can_admin() {
                    require_starter(&row, user)?;
                }
                if row.end.is_some() {
                    return Ok(row);
                }
                queries
                    .finish_agent_session(id, &end)
                    .context("update ended agent session")?;
                queries
                    .append_agent_session_event(id, at, &kind)
                    .context("record agent session end")?;
                session(queries, project, id)
            })?;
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
