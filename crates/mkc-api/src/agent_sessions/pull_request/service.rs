//! The service of Open pull request and its blocking admission.

use std::sync::Arc;

use async_trait::async_trait;
use mkc_auth::identity::Actor;
use mkc_auth::runtime::Runtime;
use mkc_domain::ids::{ProjectId, RepositoryId, UserId};
use mkc_github_interface::pull_requests::UserPullRequests;
use mkc_publications::build_eligibility::repository_access;
use mkc_store_interface::store::{Queries, Store};
use uuid::Uuid;

use crate::agent_sessions::admission::can_start;
use crate::agent_sessions::views::AgentBranchPullRequestView;
use crate::api_transaction;
use crate::error::{ApiError, ApiErrorOptionExt, ApiErrorResultExt, Result};
use crate::github_token_source::GitHubTokenSource;
use crate::platform::project_access::{ProjectAccess, ProjectReader};

use super::refusal::Refusal;
use super::title::pull_request_title;

/// What one press of Open pull request asks GitHub for.
pub(crate) struct PullRequestPlan {
    /// The reader's kept grant, whose fresh token opens the pull request.
    pub(super) grant: Uuid,
    /// The project's linked repository.
    pub(super) repository_id: RepositoryId,
    /// The linked repository's GitHub ID.
    pub(super) github_id: i64,
    /// The linked repository's current `owner/name`.
    pub(super) repository: String,
    /// The agent branch, which holds the changes.
    pub(super) head: String,
    /// The start branch, the base of the first create.
    pub(super) start_branch: String,
    /// The title of the pull request.
    pub(super) title: String,
}

/// The answer to a press: the pull request, and whether GitHub opened it at
/// this press or already had it open.
pub(crate) enum PullRequestAnswer {
    /// GitHub opened the pull request at this press.
    Opened(AgentBranchPullRequestView),
    /// GitHub already had an open pull request of the agent branch into the
    /// same base.
    AlreadyOpen(AgentBranchPullRequestView),
}

/// Open pull request, in its blocking part and its async part.
#[async_trait]
pub(crate) trait AgentPullRequests: Send + Sync {
    /// Check the role, the branch, the repository access rule and the
    /// reader's kept grant, in this order, and read what GitHub needs.
    fn admit(&self, reader: UserId, project: ProjectId, branch: Uuid) -> Result<PullRequestPlan>;
    /// Get a fresh token of the plan's grant, then open the pull request on
    /// GitHub, or find the open one, and store GitHub's answer.
    async fn open(&self, plan: PullRequestPlan) -> Result<PullRequestAnswer>;
}

/// Open pull request over the store, the token source and GitHub.
pub(crate) struct AgentPullRequestService {
    /// The store of the branches, the grants and the pull requests.
    pub(crate) store: Arc<dyn Store>,
    /// The clock of each pull request observation.
    pub(crate) runtime: Arc<dyn Runtime>,
    /// The source of a fresh token of the reader's kept grant.
    pub(crate) tokens: Arc<dyn GitHubTokenSource>,
    /// GitHub's pull request create, with the reader's token.
    pub(crate) github: Arc<dyn UserPullRequests>,
}

#[async_trait]
impl AgentPullRequests for AgentPullRequestService {
    fn admit(&self, reader: UserId, project: ProjectId, branch: Uuid) -> Result<PullRequestPlan> {
        api_transaction::run(
            self.store.as_ref(),
            true,
            "admit agent branch pull request",
            |queries| admit(queries, reader, project, branch),
        )
    }

    async fn open(&self, plan: PullRequestPlan) -> Result<PullRequestAnswer> {
        self.open_with_token(plan).await
    }
}

fn admit(
    queries: &mut dyn Queries,
    reader: UserId,
    project: ProjectId,
    branch: Uuid,
) -> Result<PullRequestPlan> {
    let access: &dyn ProjectAccess = &ProjectReader {
        actor: &Actor::User(reader),
    };
    let (project, role) = access.read(queries, project)?;
    if !can_start(role.ok_or(ApiError::NotFound)?) {
        return Err(Refusal::Role.into());
    }
    let branch = queries
        .agent_branch(project.id, branch)
        .context("read the agent branch of a pull request")?
        .ok_or(Refusal::Branch)?;
    let access = repository_access(queries, project.id)
        .context("apply the repository access rule to a pull request")?
        .ok_or(Refusal::RepositoryAccess)?;
    let grant = queries
        .usable_github_token(reader)
        .context("read the reader's kept GitHub grant")?
        .ok_or(Refusal::SignIn)?;
    let first = queries
        .first_agent_session(branch.id)
        .context("read the first session of an agent branch")?;
    let title = first
        .as_ref()
        .and_then(|first| pull_request_title(first.title.as_deref(), first.message.as_deref()))
        .ok_or_internal("an agent branch has no first message for its pull request title")?;
    Ok(PullRequestPlan {
        grant,
        repository_id: access.repository.id,
        github_id: access.repository.github_id,
        repository: access.repository.full_name,
        head: branch.name,
        start_branch: branch.start_branch,
        title,
    })
}
