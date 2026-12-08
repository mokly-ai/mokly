//! Atomic creation of agent branches, sessions, and their first messages.

use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sessions::{
    AgentBranch, AgentSession, SessionActor, SessionEventKind, SessionStart,
};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};

use super::admission::can_start;
use super::input::CreateAgentBranch;
use super::names::branch_name;
use super::reads::{branch_read, session};
use super::service::ProjectMember;
use super::views::AgentBranchCreated;

pub(super) struct SessionCreation {
    id: Uuid,
    message_id: Uuid,
    at: DateTime<Utc>,
}

impl SessionCreation {
    pub(super) fn new(runtime: &dyn Runtime) -> Self {
        Self {
            id: runtime.id(),
            message_id: runtime.id(),
            at: runtime.now(),
        }
    }
}

impl ProjectMember<'_> {
    pub(super) fn create_branch(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        input: &CreateAgentBranch,
        id: Uuid,
        creation: &SessionCreation,
        runtime: &dyn Runtime,
    ) -> Result<Reply> {
        let login = self.admit(queries, actor, creation.at)?;
        let branch = loop {
            let branch = AgentBranch {
                id,
                project_id: self.project().id,
                name: branch_name(&login, runtime)?,
                start_branch: input.start_branch.clone(),
                creator: actor.clone(),
                created_at: creation.at,
            };
            if queries
                .insert_agent_branch(&branch)
                .context("store new agent branch")?
            {
                break branch;
            }
        };
        let session = self.first_message(queries, actor, branch.id, &input.message, creation)?;
        let branch = branch_read(queries, self.project().id, branch.id)?;
        Ok(Reply::created(Payload::AgentBranchCreated(
            AgentBranchCreated {
                branch: branch.into(),
                session: session.into(),
            },
        )))
    }

    pub(super) fn create_session(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        branch: Uuid,
        message: &str,
        creation: &SessionCreation,
    ) -> Result<Reply> {
        self.admit(queries, actor, creation.at)?;
        queries
            .agent_branch(self.project().id, branch)
            .context("read session's agent branch")?
            .ok_or(ApiError::NotFound)?;
        let session = self.first_message(queries, actor, branch, message, creation)?;
        Ok(Reply::created(Payload::AgentSession(session.into())))
    }

    fn admit(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        at: DateTime<Utc>,
    ) -> Result<String> {
        if !can_start(self.role()) {
            return Err(ApiError::PermissionDenied);
        }
        self.require_plan(queries)?;
        let identity = queries
            .user_github_identity(actor.id)
            .context("read starter's GitHub account")?
            .ok_or(ApiError::PermissionDenied)?;
        self.require_sandbox_minutes(queries, at)?;
        Ok(identity.login)
    }

    fn first_message(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        branch: Uuid,
        message: &str,
        creation: &SessionCreation,
    ) -> Result<AgentSession> {
        queries
            .insert_agent_session(&SessionStart {
                id: creation.id,
                project_id: self.project().id,
                agent_branch_id: branch,
                agent: SessionAgent::Claude,
                starter: actor.clone(),
                created_at: creation.at,
            })
            .context("store new agent session")?;
        queries
            .append_agent_session_event(
                creation.id,
                creation.at,
                &SessionEventKind::Message {
                    actor: actor.clone(),
                    message_id: creation.message_id,
                    body: message.to_owned(),
                },
            )
            .context("store session's first message")?;
        session(queries, self.project().id, creation.id)
    }
}
