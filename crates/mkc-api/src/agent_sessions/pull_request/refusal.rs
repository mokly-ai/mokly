//! Every refusal of Open pull request and its answer, in one place.
//!
//! The role, the repository access rule, and GitHub's 403 or 404 to the
//! reader's token answer `permission-denied`: at this route the branch
//! exists, so a 404 says that the token cannot reach the repository. A reader
//! whose GitHub token Mokly cannot use, or GitHub refuses with a 401, gets
//! `github-sign-in-required`. GitHub's refusals of the create give
//! `pull-request-no-commits` or `start-branch-missing`, and a refusal that
//! GitHub's fields and the reads leave unexplained gives `internal-error`. A
//! rate limit, an outage and every other provider outcome keep the generic
//! mapping of provider outcomes.

use mkc_github_interface::error::Error;

use crate::error::{AgentSessionError, ApiError};

/// Why Open pull request refuses a press that passed member access.
#[derive(Debug)]
pub(super) enum Refusal {
    /// The reader's project role cannot start an agent branch.
    Role,
    /// The project has no agent branch with the requested ID.
    Branch,
    /// The project's repository fails the repository access rule.
    RepositoryAccess,
    /// Mokly holds no GitHub token of the reader that it can use. Only a new
    /// GitHub sign-in helps.
    SignIn,
    /// The token source gave no token, and the reader's grant stays usable.
    TokenUnavailable,
    /// GitHub does not have the agent branch, or the branch has no commit
    /// that the base lacks.
    NoCommits,
    /// GitHub no longer has the start branch, and no merged pull request of
    /// the start branch gives another base.
    StartBranchMissing,
    /// GitHub refused the create and named neither branch, the agent branch
    /// has no open pull request into the base, and GitHub's compare shows a
    /// commit that the base lacks.
    Unexplained,
    /// GitHub refused or failed a call that carried the reader's token.
    GitHub(Error),
}

impl From<Error> for Refusal {
    fn from(error: Error) -> Self {
        Self::GitHub(error)
    }
}

impl From<Refusal> for ApiError {
    fn from(refusal: Refusal) -> Self {
        match refusal {
            Refusal::Role
            | Refusal::RepositoryAccess
            | Refusal::GitHub(Error::Forbidden | Error::NotFound) => Self::PermissionDenied,
            Refusal::Branch => Self::NotFound,
            Refusal::SignIn | Refusal::GitHub(Error::Unauthorized) => {
                Self::AgentSession(AgentSessionError::GitHubSignInRequired)
            }
            Refusal::TokenUnavailable => Self::Unavailable,
            Refusal::NoCommits => Self::AgentSession(AgentSessionError::PullRequestNoCommits),
            Refusal::StartBranchMissing => {
                Self::AgentSession(AgentSessionError::StartBranchMissing)
            }
            Refusal::Unexplained => Self::internal_message(
                "GitHub refused a pull request of a branch with a commit that its base lacks",
            ),
            Refusal::GitHub(error) => error.into(),
        }
    }
}
