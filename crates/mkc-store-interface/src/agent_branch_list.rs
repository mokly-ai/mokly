//! The rows and sort key of a project's agent branch list.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::agent_sandboxes::BranchSandboxFact;
use crate::agent_sessions::AgentBranch;
use crate::connect_link::ServeState;

/// The descending creation time and ID that place a branch in its project list.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AgentBranchKey {
    /// Branch creation time.
    pub created_at: DateTime<Utc>,
    /// Branch ID to break ties.
    pub id: Uuid,
}

/// An agent branch with the GitHub and sandbox facts that its read shows.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AgentBranchRead {
    /// The stored branch.
    pub branch: AgentBranch,
    /// Commits of the agent branch that its start branch lacks.
    pub commits: i64,
    /// Whether the newest tip that GitHub reported for the branch's name, in
    /// the project's linked repository, names a commit.
    pub on_github: bool,
    /// The branch's pull request in the linked repository, if it has one.
    pub pull_request: Option<BranchPullRequest>,
    /// The branch's current sandbox record ID, if the branch has one.
    pub sandbox_id: Option<Uuid>,
    /// The state of the branch's current sandbox record.
    pub sandbox: BranchSandboxFact,
    /// The current link of the branch's current sandbox record, or none when the branch has no
    /// record that has not ended or the record has no link.
    pub sandbox_link: Option<BranchSandboxLink>,
}

impl AgentBranchRead {
    /// Return the key of this row for the next list page.
    pub fn key(&self) -> AgentBranchKey {
        AgentBranchKey {
            created_at: self.branch.created_at,
            id: self.branch.id,
        }
    }
}

/// The current link of a sandbox record: its link that no exchange replaced.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BranchSandboxLink {
    /// The link ID, the `id` of the link's `connect-link` notices.
    pub id: Uuid,
    /// Whether the link is online.
    pub online: bool,
    /// Last serve report, or none before the link's first report.
    pub serve: Option<ServeState>,
}

/// The pull request that an agent branch's read shows.
///
/// Its head is the branch, and both its head and its base repository are the
/// project's linked repository. An open pull request comes first: the one
/// into the start branch, then the highest number. Without an open one, the
/// highest number comes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BranchPullRequest {
    /// Repository-local pull request number.
    pub number: i64,
    /// Whether the pull request is open.
    pub open: bool,
    /// Whether the pull request was merged.
    pub merged: bool,
    /// The linked repository's current `owner/name`.
    pub repository: String,
}
