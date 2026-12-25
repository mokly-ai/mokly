//! The view sandbox of a branch or pull request with no ready publication, and its start body.

use mkc_domain::ids::ProjectId;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::{ApiError, Result};
use crate::input::full_commit_sha;

use super::views::AgentBranchSandboxView;

/// A reference to a branch or pull request of the project.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Deserialize, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "kebab-case", deny_unknown_fields)]
pub enum ViewSandboxReference {
    /// A branch of the project.
    Branch {
        /// Nonempty branch name with no control characters and at most 255 UTF-8 bytes.
        #[schema(min_length = 1, max_length = 255)]
        name: String,
    },
    /// A pull request from the project's repository.
    PullRequest {
        #[schema(minimum = 1)]
        number: i64,
    },
}

impl ViewSandboxReference {
    /// Refuse a branch that is empty, longer than 255 bytes or holds a control character, and
    /// a pull request number below one.
    pub fn validate(&self) -> Result<()> {
        let valid = match self {
            Self::Branch { name } => {
                !name.is_empty() && name.len() <= 255 && !name.chars().any(char::is_control)
            }
            Self::PullRequest { number } => *number > 0,
        };
        if !valid {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
}

/// The body of the view sandbox start.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct StartViewSandbox {
    pub reference: ViewSandboxReference,
    /// The pinned commit that the sandbox checks out, or null for the head of the reference.
    /// Background preparation requires the full SHA of the observed head.
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub commit: Option<String>,
}

/// The optional mode of a view sandbox start. When absent, the request is a foreground start.
#[derive(Clone, Copy, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum StartViewSandboxMode {
    /// Prepare the exact observed head without resuming or starting beside a build.
    Background,
}

/// The answer to a view sandbox start in foreground or background mode.
#[derive(Debug, Serialize, ToSchema)]
#[serde(untagged)]
pub enum StartViewSandboxAnswer {
    /// Foreground start or resume.
    Foreground(ViewSandboxView),
    /// Background preparation of the exact observed head.
    Background(ViewSandboxPreparation),
}

/// What a visible viewer needs to know about preparation of the exact head.
#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "outcome", rename_all = "kebab-case", deny_unknown_fields)]
pub enum ViewSandboxPreparation {
    /// A new or existing record, which preparation did not resume.
    Sandbox {
        /// The record to follow, even when it is paused or lost.
        sandbox: ViewSandboxView,
    },
    /// A build of that commit is getting it ready.
    Waiting,
    /// The commit could not get ready.
    Failed,
    /// The commit already has a ready publication.
    Ready,
    /// The reference no longer has this head.
    Stale,
}

impl StartViewSandbox {
    /// Refuse an invalid reference, and a commit that is no full lowercase hexadecimal SHA.
    pub fn validate(&self) -> Result<()> {
        self.reference.validate()?;
        if self
            .commit
            .as_deref()
            .is_some_and(|commit| !full_commit_sha(commit))
        {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
}

/// The live sandbox that shows a project reader a reference, or one commit of it, with no ready
/// publication.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Deserialize, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ViewSandbox)]
pub struct ViewSandboxView {
    /// The view sandbox ID, the same while its sandbox pauses and resumes. A view sandbox that
    /// ended gets a new ID at its next start.
    pub id: Uuid,
    #[schema(inline, format = Uuid)]
    pub project_id: ProjectId,
    pub reference: ViewSandboxReference,
    /// The pinned commit, or null for a view sandbox that follows the head of the reference.
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub commit: Option<String>,
    /// The head that the sandbox checked out, or null before its first checkout.
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub head_sha: Option<String>,
    /// The state of the view sandbox's sandbox, its setup step and its link.
    pub sandbox: AgentBranchSandboxView,
}
