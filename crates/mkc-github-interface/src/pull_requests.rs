//! Pull request, review and review-comment provider operations.

use serde::{Deserialize, Serialize};

use crate::credentials::Secret;
use crate::error::Result;

/// Open/closed GitHub pull request state; merged is a separate property.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum State {
    /// Accepts further updates.
    Open,
    /// Closed, with or without a merge.
    Closed,
}

/// Branch and commit at one side of a pull request.
#[derive(Clone, Debug, Deserialize)]
pub struct Ref {
    /// Branch name.
    #[serde(rename = "ref")]
    pub name: String,
    /// Full commit SHA.
    pub sha: String,
    /// Repository at this side; null when GitHub no longer has the repository.
    pub repo: Option<RefRepository>,
}

/// Stable repository identity used to enforce the cloud build fork rule.
#[derive(Clone, Debug, Deserialize)]
pub struct RefRepository {
    /// Provider repository ID, independent of a rename.
    pub id: i64,
}

/// Current pull request metadata used for publication association.
#[derive(Clone, Debug, Deserialize)]
#[serde(from = "PullRequestResponse")]
pub struct PullRequest {
    /// Repository-local PR number.
    pub number: i64,
    /// User-authored title.
    pub title: String,
    /// Provider author login, absent when the provider omits its user object.
    pub author: Option<String>,
    /// Current lifecycle.
    pub state: State,
    /// Whether the closed pull request was merged.
    pub merged: bool,
    /// Source branch and SHA.
    pub head: Ref,
    /// Destination branch and SHA.
    pub base: Ref,
}

/// GitHub list responses carry merged_at instead of the detail endpoint's merged flag.
#[derive(Deserialize)]
struct PullRequestResponse {
    number: i64,
    title: String,
    user: Option<Author>,
    state: State,
    merged: Option<bool>,
    merged_at: Option<String>,
    head: Ref,
    base: Ref,
}

#[derive(Deserialize)]
struct Author {
    login: String,
}

impl From<PullRequestResponse> for PullRequest {
    fn from(value: PullRequestResponse) -> Self {
        Self {
            number: value.number,
            title: value.title,
            author: value.user.map(|user| user.login),
            state: value.state,
            merged: value.merged.unwrap_or(value.merged_at.is_some()),
            head: value.head,
            base: value.base,
        }
    }
}

/// Review event sent to GitHub.
#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ReviewEvent {
    /// Approve the reviewed commit.
    Approve,
    /// Request changes.
    RequestChanges,
    /// Leave feedback without approval semantics.
    Comment,
}

/// Review pinned to a specific commit.
#[derive(Clone, Debug, Serialize)]
pub struct Review {
    /// Reviewed commit SHA.
    pub commit_id: String,
    /// Markdown feedback.
    pub body: String,
    /// Review outcome.
    pub event: ReviewEvent,
}

/// Right-side line comment on a specific pull request commit.
#[derive(Clone, Debug, Serialize)]
pub struct Comment {
    /// Markdown comment body.
    pub body: String,
    /// Reviewed commit SHA.
    pub commit_id: String,
    /// Repository-relative changed file.
    pub path: String,
    /// Positive line number on the selected side.
    pub line: u32,
    /// Diff side selected by the caller.
    pub side: Side,
}

/// A side of a pull request's diff.
#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Side {
    /// Removed/base line.
    Left,
    /// Added/head line.
    Right,
}

/// Identity of a created review or comment.
#[derive(Clone, Debug, Deserialize)]
pub struct Created {
    /// GitHub record ID.
    pub id: i64,
    /// GitHub's browser URL.
    pub html_url: String,
}

/// A new pull request from one branch of a repository into another branch of
/// the same repository.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct NewPullRequest {
    /// User-visible title, at most 256 characters.
    pub title: String,
    /// The branch that holds the changes.
    pub head: String,
    /// The branch that the changes go into.
    pub base: String,
    /// Whether GitHub opens the pull request as a draft.
    pub draft: bool,
}

/// GitHub's answer to the create of a pull request.
#[derive(Clone, Debug)]
pub enum CreateOutcome {
    /// GitHub opened the pull request.
    Opened(PullRequest),
    /// GitHub refused the create with HTTP 422.
    Refused(CreateRefusal),
}

/// What GitHub named when it refused the create of a pull request with HTTP
/// 422. It comes from the `field` of each error that GitHub lists, never from
/// GitHub's message text.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CreateRefusal {
    /// GitHub named the head, as for a head branch that it does not have. The
    /// head wins when GitHub names both branches.
    Head,
    /// GitHub named the base and not the head, as for a base branch that it
    /// does not have.
    Base,
    /// GitHub named neither branch, as for an open pull request of the same
    /// branches or a head with no commit that the base lacks.
    Neither,
}

/// A read of the pull requests whose head is one branch of a repository.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HeadPullRequests {
    /// The state of the pull requests.
    pub state: State,
    /// The head branch, a branch of the repository itself, not of a fork.
    pub head: String,
    /// The base branch, or none for any base.
    pub base: Option<String>,
}

/// Pull request calls made with a member's own GitHub App user token, so that
/// GitHub names the member as the author and checks the member's access.
#[unimock::unimock(api = UserPullRequestsMock)]
pub trait UserPullRequests: Send + Sync {
    /// Open `pull` in `repository`, an `owner/name` full name, with `token`.
    /// GitHub's refusal with HTTP 422 is an outcome, not an error.
    fn create(
        &self,
        token: &Secret,
        repository: &str,
        pull: &NewPullRequest,
    ) -> Result<CreateOutcome>;
    /// The pull requests of `repository` that `query` selects, with `token`.
    /// The answer is one page: the newest 100.
    fn list_by_head(
        &self,
        token: &Secret,
        repository: &str,
        query: &HeadPullRequests,
    ) -> Result<Vec<PullRequest>>;
    /// The number of commits that the branch `head` of `repository` has and
    /// the branch `base` lacks, from GitHub's compare, with `token`.
    fn ahead_by(&self, token: &Secret, repository: &str, base: &str, head: &str) -> Result<u64>;
}

/// PR reads and writes; cloud review product policy belongs to a later milestone.
#[unimock::unimock(api = PullRequestsMock)]
pub trait PullRequests: Send + Sync {
    /// Fetch current state of one PR.
    fn get(&self, installation: i64, repository: &str, number: i64) -> Result<PullRequest>;
    /// List current PRs of the requested state.
    fn list(&self, installation: i64, repository: &str, state: State) -> Result<Vec<PullRequest>>;
    /// Submit a review pinned to a commit.
    fn review(
        &self,
        installation: i64,
        repository: &str,
        number: i64,
        review: &Review,
    ) -> Result<Created>;
    /// Create a review comment pinned to a diff line.
    fn comment(
        &self,
        installation: i64,
        repository: &str,
        number: i64,
        comment: &Comment,
    ) -> Result<Created>;
}
