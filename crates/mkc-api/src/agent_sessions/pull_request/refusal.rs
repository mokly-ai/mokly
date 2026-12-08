//! Every refusal of Open pull request and its answer, in one place.
//!
//! Until decision 1500 of the agents panel plan is answered, the route gives
//! interim answers: `permission-denied` when the repository access rule
//! fails, when the reader has no usable kept grant, and when GitHub refuses
//! the reader's token. Every other GitHub outcome keeps the generic mapping
//! of provider outcomes, so a refused create gives `internal-error`.

use mkc_github_interface::error::Error;

use crate::error::ApiError;

/// Why Open pull request refuses a press that passed member access.
#[derive(Debug)]
pub(super) enum Refusal {
    /// The reader's project role cannot start an agent branch.
    Role,
    /// The project has no agent branch with the requested ID.
    Branch,
    /// The project's repository fails the repository access rule.
    RepositoryAccess,
    /// Mokly holds no GitHub token of the reader that it can use, or GitHub
    /// refused the reader's token. Only a new GitHub sign-in helps.
    SignIn,
    /// The token source gave no token, and the reader's grant stays usable.
    TokenUnavailable,
    /// GitHub refused or failed the request that carried the reader's token.
    GitHub(Error),
}

impl From<Error> for Refusal {
    fn from(error: Error) -> Self {
        match error {
            Error::Unauthorized => Self::SignIn,
            error => Self::GitHub(error),
        }
    }
}

impl From<Refusal> for ApiError {
    fn from(refusal: Refusal) -> Self {
        match refusal {
            Refusal::Role | Refusal::RepositoryAccess | Refusal::SignIn => Self::PermissionDenied,
            Refusal::Branch => Self::NotFound,
            Refusal::TokenUnavailable => Self::Unavailable,
            Refusal::GitHub(error) => error.into(),
        }
    }
}
