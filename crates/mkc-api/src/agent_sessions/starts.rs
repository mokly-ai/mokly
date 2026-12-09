//! Create agent branches, sessions and first messages in one transaction.

use chrono::{DateTime, Utc};
use mkc_auth::runtime::Runtime;
use mkc_domain::values::{AgentEffort, AgentModel, SessionAgent};
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::agent_session_messages::SessionMessage;
use mkc_store_interface::agent_sessions::{AgentBranch, AgentSession, SessionActor, SessionStart};
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use crate::agent_turns::login::TurnPayer;
use crate::agent_turns::service::StartTurn;
use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};

use super::admission::can_start;
use super::input::{CreateAgentBranch, CreateAgentBranchSession};
use super::names::{branch_name, follows_rule, github_login};
use super::reads::{branch_read, session};
use super::sandboxes::{MessageBranch, SandboxStep, SandboxTrigger};
use super::service::ProjectMember;
use super::views::{AgentBranchCreated, AgentSessionView};
use super::writes::Submission;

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

    fn trigger<'a>(&self, actor: &SessionActor, runtime: &'a dyn Runtime) -> SandboxTrigger<'a> {
        SandboxTrigger {
            reader: actor.id,
            session: self.id,
            at: self.at,
            runtime,
        }
    }

    fn submission(
        &self,
        actor: &SessionActor,
        body: &str,
        model: AgentModel,
        effort: AgentEffort,
    ) -> Submission {
        Submission {
            actor: actor.clone(),
            message: SessionMessage {
                id: self.message_id,
                body: body.to_owned(),
                model,
                effort,
            },
            at: self.at,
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
    ) -> Result<Reply> {
        let (github, _) = self.admit(queries, actor, creation.at)?;
        let trigger = creation.trigger(actor, self.runtime);
        let step = SandboxStep::lock(queries, MessageBranch::New(id))?;
        let start = self.session_start(actor, id, creation);
        self.with_sandbox_step(queries, &trigger, step, |queries, _| {
            let name = match input.name.as_deref() {
                Some(name) if follows_rule(name, &github) => name.to_owned(),
                _ => branch_name(&github, self.runtime)?,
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
                branch.name = branch_name(&github, self.runtime)?;
            }
            queries
                .insert_agent_session(&start)
                .context("store new agent session")
        })?;
        let submission = creation.submission(actor, &input.message, input.model, input.effort);
        submission.append(queries, start.id)?;
        let session = self.created_session(queries, &start)?;
        let branch = branch_read(queries, self.project().id, id)?;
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
        input: &CreateAgentBranchSession,
        creation: &SessionCreation,
    ) -> Result<Reply> {
        let (_, login) = self.admit(queries, actor, creation.at)?;
        queries
            .agent_branch(self.project().id, branch)
            .context("read session's agent branch")?
            .ok_or(ApiError::NotFound)?;
        let trigger = creation.trigger(actor, self.runtime);
        let step = SandboxStep::lock(queries, MessageBranch::Existing(branch))?;
        let start = self.session_start(actor, branch, creation);
        let submission = creation.submission(actor, &input.message, input.model, input.effort);
        let turns = self.turns()?;
        let turn = self.with_sandbox_step(queries, &trigger, step, |queries, running| {
            if let Some(sandbox) = running {
                return Ok(Some(turns.start(
                    queries,
                    &StartTurn {
                        id: self.runtime.id(),
                        sandbox,
                        session: &start,
                        new_session: true,
                        at: creation.at,
                        login,
                        first: &submission.message,
                        later: &[],
                    },
                )?));
            }
            queries
                .insert_agent_session(&start)
                .context("store new agent session")?;
            Ok(None)
        })?;
        submission.append(queries, start.id)?;
        if let Some(turn) = turn {
            turns.record_start(queries, start.id, creation.at, turn)?;
        }
        let session = self.created_session(queries, &start)?;
        Ok(Reply::created(Payload::AgentSession(
            AgentSessionView::new(session, false),
        )))
    }

    fn admit(
        &self,
        queries: &mut dyn Queries,
        actor: &SessionActor,
        at: DateTime<Utc>,
    ) -> Result<(String, TurnLogin)> {
        if !can_start(self.role()) {
            return Err(ApiError::PermissionDenied);
        }
        self.require_plan(queries)?;
        let github = github_login(queries, actor.id)?;
        self.require_repository(queries)?;
        let pool = self.require_sandbox_minutes(queries, at)?;
        let login = self.turns()?.admit_login(
            queries,
            TurnPayer {
                workspace: self.project().organization_id,
                starter: actor.id,
                agent: SessionAgent::Claude,
            },
            &pool,
            at,
        )?;
        Ok((github, login))
    }

    fn session_start(
        &self,
        actor: &SessionActor,
        branch: Uuid,
        creation: &SessionCreation,
    ) -> SessionStart {
        SessionStart {
            id: creation.id,
            project_id: self.project().id,
            agent_branch_id: branch,
            agent: SessionAgent::Claude,
            starter: actor.clone(),
            created_at: creation.at,
        }
    }

    fn created_session(
        &self,
        queries: &mut dyn Queries,
        start: &SessionStart,
    ) -> Result<AgentSession> {
        session(queries, self.project().id, start.id, start.created_at)
    }
}
