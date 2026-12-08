//! Atomic creation of agent branches, sessions, and their first messages.

use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_domain::values::{Plan, Role, SessionAgent};
use mkc_store_interface::agent_sessions::{
    AgentBranch, AgentSession, SessionActor, SessionEventKind, SessionStart,
};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::error_data::PlanRequired;
use crate::payload::{Payload, Reply};

use super::input::CreateAgentBranch;
use super::names::{branch_name, follows_rule, github_login};
use super::reads::session;
use super::service::ProjectMember;
use super::views::{AgentBranchCreated, AgentSessionView};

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

impl ProjectMember {
    pub(super) fn create_branch(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        input: &CreateAgentBranch,
        id: Uuid,
        creation: &SessionCreation,
        runtime: &dyn Runtime,
    ) -> Result<Reply> {
        let login = self.admit(queries, actor)?;
        let name = match input.name.as_deref() {
            Some(name) if follows_rule(name, &login) => name.to_owned(),
            _ => branch_name(&login, runtime)?,
        };
        let mut branch = AgentBranch {
            id,
            project_id: self.project().id,
            name,
            start_branch: input.start_branch.clone(),
            creator: actor.clone(),
            created_at: creation.at,
        };
        while !queries
            .insert_agent_branch(&branch)
            .context("store new agent branch")?
        {
            branch.name = branch_name(&login, runtime)?;
        }
        let session = self.first_message(queries, actor, branch.id, &input.message, creation)?;
        Ok(Reply::created(Payload::AgentBranchCreated(
            AgentBranchCreated {
                branch: branch.into(),
                session: AgentSessionView::new(session, false),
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
        self.admit(queries, actor)?;
        queries
            .agent_branch(self.project().id, branch)
            .context("read session's agent branch")?
            .ok_or(ApiError::NotFound)?;
        let session = self.first_message(queries, actor, branch, message, creation)?;
        Ok(Reply::created(Payload::AgentSession(
            AgentSessionView::new(session, false),
        )))
    }

    fn admit(&self, queries: &mut dyn Queries, actor: &SessionActor) -> Result<String> {
        if self.role() < Role::Member {
            return Err(ApiError::PermissionDenied);
        }
        let plan = queries
            .lock_agent_session_plan(self.project().organization_id)
            .context("read workspace session plan")?
            .ok_or(ApiError::NotFound)?;
        if !plan.allows_publication(self.project().visibility) {
            return Err(ApiError::PlanRequired(PlanRequired {
                required_plan: Plan::Team,
                feature: "private-projects".to_owned(),
            }));
        }
        github_login(queries, actor.id)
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
