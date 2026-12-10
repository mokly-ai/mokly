//! REST session, branch, branch sandbox and actor views.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{ProjectId, UserId};
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_branch_list::{AgentBranchRead, BranchSandboxLink};
use mkc_store_interface::agent_sandboxes::{BranchSandboxFact, BranchSandboxSetup};
use mkc_store_interface::agent_sessions::{AgentSession, SessionActivity, SessionActor};
use mkc_store_interface::connect_link::ServeState;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::viewer::projection::{pull_request_url, pull_state};
use crate::viewer::views::PullState;

use super::credits::AgentSessionCredits;

#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentSession)]
pub(crate) struct AgentSessionView<Credits = Option<AgentSessionCredits>> {
    pub(super) id: Uuid,
    #[schema(inline, format = Uuid)]
    pub(super) project_id: ProjectId,
    pub(super) agent_branch_id: Uuid,
    pub(super) branch: String,
    #[schema(required)]
    pub(super) title: Option<String>,
    pub(super) agent: SessionAgent,
    pub(super) starter: Actor,
    pub(super) created_at: DateTime<Utc>,
    #[schema(minimum = 0, maximum = 9007199254740991.0)]
    pub(super) last_sequence: i64,
    /// True when the reader of this request hid the session's tab.
    pub(super) hidden: bool,
    /// The session's running turn or waiting messages.
    activity: AgentSessionActivity,
    /// The starter's current Mokly credit facts when available, or null.
    #[schema(required, value_type = Option<AgentSessionCredits>)]
    credits: Credits,
}

#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
enum AgentSessionActivity {
    Idle,
    Waiting,
    Running,
    Stopping,
}

impl From<SessionActivity> for AgentSessionActivity {
    fn from(value: SessionActivity) -> Self {
        match value {
            SessionActivity::Idle => Self::Idle,
            SessionActivity::Waiting => Self::Waiting,
            SessionActivity::Running => Self::Running,
            SessionActivity::Stopping => Self::Stopping,
        }
    }
}

impl<Credits> AgentSessionView<Credits> {
    /// The reader's view of a stored session, with its tab state and optional credit facts.
    pub(super) fn new(row: AgentSession, hidden: bool, credits: Credits) -> Self {
        Self {
            id: row.start.id,
            project_id: row.start.project_id,
            agent_branch_id: row.start.agent_branch_id,
            branch: row.branch,
            title: row.title,
            agent: row.start.agent,
            starter: row.start.starter.into(),
            created_at: row.start.created_at,
            last_sequence: row.last_sequence,
            hidden,
            activity: row.activity.into(),
            credits,
        }
    }
}

#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentBranch)]
pub(crate) struct AgentBranchView {
    id: Uuid,
    #[schema(inline, format = Uuid)]
    project_id: ProjectId,
    name: String,
    start_branch: String,
    creator: Actor,
    created_at: DateTime<Utc>,
    /// Commits of this branch that its start branch lacks.
    #[schema(minimum = 0, maximum = 9007199254740991.0)]
    commits: i64,
    /// Whether the newest tip that GitHub reported for the branch's name, in
    /// the project's linked repository, names a commit.
    #[serde(rename = "onGitHub")]
    on_github: bool,
    /// The branch's pull request in the project's linked repository, or null.
    #[schema(required)]
    pull_request: Option<AgentBranchPullRequestView>,
    /// The state of the branch's sandbox and its setup step.
    sandbox: AgentBranchSandboxView,
}

impl From<AgentBranchRead> for AgentBranchView {
    fn from(read: AgentBranchRead) -> Self {
        let AgentBranchRead {
            branch,
            commits,
            on_github,
            pull_request,
            sandbox,
            sandbox_link,
            ..
        } = read;
        Self {
            id: branch.id,
            project_id: branch.project_id,
            name: branch.name,
            start_branch: branch.start_branch,
            creator: branch.creator.into(),
            created_at: branch.created_at,
            commits,
            on_github,
            pull_request: pull_request.map(|pull| {
                AgentBranchPullRequestView::new(
                    &pull.repository,
                    pull.number,
                    pull.open,
                    pull.merged,
                )
            }),
            sandbox: AgentBranchSandboxView::new(sandbox, sandbox_link),
        }
    }
}

/// The sandbox of an agent branch.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentBranchSandbox)]
pub(crate) struct AgentBranchSandboxView {
    #[schema(inline)]
    state: SandboxState,
    /// The setup step while the sandbox starts and its setup is not done, else null.
    #[schema(required, inline)]
    step: Option<SandboxStep>,
    /// The current link of the sandbox and whether it is online, or null when the sandbox has
    /// no link.
    #[schema(required)]
    link: Option<AgentBranchSandboxLinkView>,
}

/// The link that a branch sandbox holds to the API.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentBranchSandboxLink)]
pub(crate) struct AgentBranchSandboxLinkView {
    /// The link ID, which the live notices of the link carry as their `id`.
    id: Uuid,
    /// Whether the link is online.
    online: bool,
    /// Latest state of Serve, or null before the first report from the link.
    #[schema(required, inline)]
    serve: Option<SandboxServe>,
}

#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
enum SandboxServe {
    Starting,
    Ready,
    Stopped,
}

impl From<ServeState> for SandboxServe {
    fn from(value: ServeState) -> Self {
        match value {
            ServeState::Starting => Self::Starting,
            ServeState::Ready { .. } => Self::Ready,
            ServeState::Stopped { .. } => Self::Stopped,
        }
    }
}

/// The state of the branch's current sandbox, or `lost` when the branch has none.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
enum SandboxState {
    Starting,
    Running,
    Paused,
    Lost,
}

#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
enum SandboxStep {
    Cloning,
    StartingScreens,
    Installing,
}

impl AgentBranchSandboxView {
    /// The view of the state of a branch's sandbox and of its current link.
    fn new(fact: BranchSandboxFact, link: Option<BranchSandboxLink>) -> Self {
        let (state, step) = match fact {
            BranchSandboxFact::Starting(setup) => (
                SandboxState::Starting,
                match setup {
                    BranchSandboxSetup::Cloning => Some(SandboxStep::Cloning),
                    BranchSandboxSetup::StartingScreens => Some(SandboxStep::StartingScreens),
                    BranchSandboxSetup::Installing => Some(SandboxStep::Installing),
                    BranchSandboxSetup::Done => None,
                },
            ),
            BranchSandboxFact::Running => (SandboxState::Running, None),
            BranchSandboxFact::Paused => (SandboxState::Paused, None),
            BranchSandboxFact::Lost => (SandboxState::Lost, None),
        };
        Self {
            state,
            step,
            link: link.map(|link| AgentBranchSandboxLinkView {
                id: link.id,
                online: link.online,
                serve: link.serve.map(SandboxServe::from),
            }),
        }
    }
}

/// The pull request of an agent branch.
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentBranchPullRequest)]
pub(crate) struct AgentBranchPullRequestView {
    #[schema(minimum = 1)]
    number: i64,
    #[schema(inline)]
    state: PullState,
    /// The pull request on GitHub, with the repository's current name.
    #[schema(format = "uri")]
    url: String,
}

impl AgentBranchPullRequestView {
    /// The view of pull request `number` of `repository`, the repository's
    /// current `owner/name`.
    pub(crate) fn new(repository: &str, number: i64, open: bool, merged: bool) -> Self {
        Self {
            number,
            state: pull_state(open, merged),
            url: pull_request_url(repository, number),
        }
    }
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct AgentBranchCreated {
    pub(super) branch: AgentBranchView,
    pub(super) session: AgentSessionView,
}

/// A free branch name for the reader, which nothing reserves.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct AgentBranchNameSuggestion {
    /// A name of the form {login}/{city}-{suffix} that no agent branch of the project had
    /// when the API read it.
    pub(super) name: String,
}

#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionActor)]
pub(super) struct Actor {
    #[schema(inline, format = Uuid)]
    id: UserId,
    name: String,
}

impl From<SessionActor> for Actor {
    fn from(actor: SessionActor) -> Self {
        Self {
            id: actor.id,
            name: actor.name,
        }
    }
}
