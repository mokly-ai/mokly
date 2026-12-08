//! Authenticate member-only session routes before validating their inputs.

use std::sync::Arc;

use mkc_auth::service::Identity;
use mkc_store_interface::agent_sessions::SessionActor;

use crate::agent_sessions::input::{Action, pull_request_target};
use crate::agent_sessions::pull_request::service::{
    AgentPullRequests, PullRequestAnswer, PullRequestPlan,
};
use crate::dispatch::{ApiDispatcher, Request};
use crate::error::{ApiError, Result};
use crate::payload::{Payload, Reply};

/// An admitted press of Open pull request, which waits for its token outside
/// the blocking pool.
pub(crate) struct AdmittedPullRequest {
    service: Arc<dyn AgentPullRequests>,
    plan: PullRequestPlan,
}

impl ApiDispatcher {
    pub(crate) fn dispatch_agent_sessions(&self, mut request: Request) -> Result<Reply> {
        let identity = self.agent_reader(&mut request)?;
        let (project, action) = Action::parse(
            request.operation,
            &request.params,
            &request.body,
            &request.query,
        )?;
        self.agent_sessions.execute(
            SessionActor {
                id: identity.user.id,
                name: identity.user.name,
            },
            project,
            action,
        )
    }

    /// Admit a press of Open pull request. Without its service, which needs
    /// the GitHub settings and the gateway, the route answers
    /// `operation-unavailable` before it authenticates the reader.
    pub(crate) fn admit_pull_request(&self, mut request: Request) -> Result<AdmittedPullRequest> {
        let service = self
            .pull_requests
            .clone()
            .ok_or(ApiError::OperationUnavailable)?;
        let identity = self.agent_reader(&mut request)?;
        let (project, branch) =
            pull_request_target(&request.params, &request.body, &request.query)?;
        let plan = service.admit(identity.user.id, project, branch)?;
        Ok(AdmittedPullRequest { service, plan })
    }

    /// Authenticate the reader, then check CSRF for a write, then report a
    /// body that the router refused.
    fn agent_reader(&self, request: &mut Request) -> Result<Identity> {
        let credential = match request.credential.as_deref() {
            Some(credential) => credential,
            None if request.mutating => return Err(ApiError::Unauthenticated),
            None => return Err(ApiError::NotFound),
        };
        let identity = self.auth.authenticate(credential)?;
        if request.mutating {
            self.auth.csrf(
                &identity,
                request.origin.as_deref(),
                request.csrf.as_deref(),
            )?;
        }
        if let Some(error) = request.body_error.take() {
            return Err(error);
        }
        Ok(identity)
    }
}

impl AdmittedPullRequest {
    /// Open the pull request and answer 201 with it, or answer 200 with the
    /// open pull request that GitHub already had.
    pub(crate) async fn finish(self) -> Result<Reply> {
        Ok(match self.service.open(self.plan).await? {
            PullRequestAnswer::Opened(pull_request) => {
                Reply::created(Payload::AgentBranchPullRequest(pull_request))
            }
            PullRequestAnswer::AlreadyOpen(pull_request) => {
                Reply::ok(Payload::AgentBranchPullRequest(pull_request))
            }
        })
    }
}
