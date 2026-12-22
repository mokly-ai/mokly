//! The view sandbox of a branch or pull request with no ready publication, and its start body.

use mkc_domain::ids::ProjectId;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;

use crate::error::{ApiError, Result};

use super::views::AgentBranchSandboxView;

/// The branch or pull request that a view sandbox shows.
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
    /// An open pull request from the project's repository.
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
    #[schema(required, pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub commit: Option<String>,
}

impl StartViewSandbox {
    /// Refuse an invalid reference, and a commit that is no full lowercase hexadecimal SHA.
    pub fn validate(&self) -> Result<()> {
        self.reference.validate()?;
        let sha = |commit: &str| {
            matches!(commit.len(), 40 | 64)
                && commit
                    .bytes()
                    .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
        };
        if self.commit.as_deref().is_some_and(|commit| !sha(commit)) {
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
