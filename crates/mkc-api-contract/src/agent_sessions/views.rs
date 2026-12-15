//! REST session, branch, branch sandbox and actor views.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::SessionAgent;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::viewer::views::PullState;

use super::credits::AgentSessionCredits;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentSession)]
pub struct AgentSessionView<Credits = Option<AgentSessionCredits>> {
    pub id: Uuid,
    #[schema(inline, format = Uuid)]
    pub project_id: ProjectId,
    pub agent_branch_id: Uuid,
    pub branch: String,
    #[schema(required)]
    pub title: Option<String>,
    pub agent: SessionAgent,
    pub starter: Actor,
    pub created_at: DateTime<Utc>,
    #[schema(minimum = 0, maximum = 9007199254740991.0)]
    pub last_sequence: i64,
    /// True when the reader of this request hid the session's tab.
    pub hidden: bool,
    /// The session's running turn or waiting messages.
    pub activity: AgentSessionActivity,
    /// The starter's current Mokly credit facts when available, or null.
    #[schema(required, value_type = Option<AgentSessionCredits>)]
    pub credits: Credits,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum AgentSessionActivity {
    Idle,
    Waiting,
    Running,
    Stopping,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentBranch)]
pub struct AgentBranchView {
    pub id: Uuid,
    #[schema(inline, format = Uuid)]
    pub project_id: ProjectId,
    pub name: String,
    pub start_branch: String,
    pub creator: Actor,
    pub created_at: DateTime<Utc>,
    /// Commits of this branch that its start branch lacks.
    #[schema(minimum = 0, maximum = 9007199254740991.0)]
    pub commits: i64,
    /// Whether the newest tip that GitHub reported for the branch's name, in
    /// the project's linked repository, names a commit.
    #[serde(rename = "onGitHub")]
    pub on_github: bool,
    /// The branch's pull request in the project's linked repository, or null.
    #[schema(required)]
    pub pull_request: Option<AgentBranchPullRequestView>,
    /// The state of the branch's sandbox and its setup step.
    pub sandbox: AgentBranchSandboxView,
}

/// The sandbox of an agent branch.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentBranchSandbox)]
pub struct AgentBranchSandboxView {
    #[schema(inline)]
    pub state: SandboxState,
    /// The setup step while the sandbox starts and its setup is not done, else null.
    #[schema(required, inline)]
    pub step: Option<SandboxStep>,
    /// The current link of the sandbox and whether it is online, or null when the sandbox has
    /// no link.
    #[schema(required)]
    pub link: Option<AgentBranchSandboxLinkView>,
}

/// The link that a branch sandbox holds to the API.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentBranchSandboxLink)]
pub struct AgentBranchSandboxLinkView {
    /// The link ID, which the live notices of the link carry as their `id`.
    pub id: Uuid,
    /// Whether the link is online.
    pub online: bool,
    /// Latest state of Serve, or null before the first report from the link.
    #[schema(required, inline)]
    pub serve: Option<SandboxServe>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum SandboxServe {
    Starting,
    Ready,
    Stopped,
}

/// The state of the branch's current sandbox, or `lost` when the branch has none.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum SandboxState {
    Starting,
    Running,
    Paused,
    Lost,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum SandboxStep {
    Cloning,
    StartingScreens,
    Installing,
}

/// The pull request of an agent branch.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentBranchPullRequest)]
pub struct AgentBranchPullRequestView {
    #[schema(minimum = 1)]
    pub number: i64,
    #[schema(inline)]
    pub state: PullState,
    /// The pull request on GitHub, with the repository's current name.
    #[schema(format = "uri")]
    pub url: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct AgentBranchCreated {
    pub branch: AgentBranchView,
    pub session: AgentSessionView,
}

/// A free branch name for the reader, which nothing reserves.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct AgentBranchNameSuggestion {
    /// A name of the form {login}/{city}-{suffix} that no agent branch of the project had
    /// when the API read it.
    pub name: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionActor)]
pub struct Actor {
    #[schema(inline, format = Uuid)]
    pub id: UserId,
    pub name: String,
}
