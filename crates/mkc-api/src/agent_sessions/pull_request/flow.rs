//! What GitHub gives one press of Open pull request: the create, and the reads
//! that tell GitHub's refusals of the create apart.
//!
//! GitHub refuses a create with HTTP 422 and names the head, the base or
//! neither branch. A named head means that there is no commit to open. A named
//! base sends the pull request once more, into the base of the newest merged
//! pull request of the start branch, as GitHub moves an open pull request when
//! its base merges and goes. When GitHub names neither branch, the open pull
//! request of the same branches is the answer, and without one GitHub's
//! compare says whether the branch has a commit that the base lacks.
//!
//! A GitHub error gives the refusal of its kind of call, because a 404 of the
//! compare has another cause than a 404 of a create or of a read of pull
//! requests.

use mkc_github_interface::credentials::Secret;
use mkc_github_interface::pull_requests::{
    CreateOutcome, CreateRefusal, HeadPullRequests, NewPullRequest, PullRequest, Ref, State,
    UserPullRequests,
};

use super::refusal::Refusal;
use super::service::PullRequestPlan;

/// The pull request that a press gives.
pub(super) enum Given {
    /// GitHub opened the pull request at this press.
    Opened(PullRequest),
    /// GitHub already had an open pull request of the agent branch into the
    /// same base.
    AlreadyOpen(PullRequest),
}

/// The GitHub calls of one press, each with the reader's token.
struct Press<'a> {
    github: &'a dyn UserPullRequests,
    token: &'a Secret,
    plan: &'a PullRequestPlan,
}

/// Open the plan's pull request on GitHub with `token`, or find the open one.
///
/// GitHub gets two creates at most: one into the start branch, then one into
/// the base of the start branch's merged pull request.
pub(super) fn press(
    github: &dyn UserPullRequests,
    token: &Secret,
    plan: &PullRequestPlan,
) -> Result<Given, Refusal> {
    let press = Press {
        github,
        token,
        plan,
    };
    if let Some(given) = press.attempt(&plan.start_branch)? {
        return Ok(given);
    }
    let base = press.merged_base()?.ok_or(Refusal::StartBranchMissing)?;
    press.attempt(&base)?.ok_or(Refusal::StartBranchMissing)
}

impl Press<'_> {
    /// Create the pull request into `base`, and settle GitHub's answer. None
    /// means that GitHub named the base.
    fn attempt(&self, base: &str) -> Result<Option<Given>, Refusal> {
        let pull = NewPullRequest {
            title: self.plan.title.clone(),
            head: self.plan.head.clone(),
            base: base.to_owned(),
            draft: false,
        };
        match self.github.create(self.token, &self.plan.repository, &pull) {
            Ok(CreateOutcome::Opened(pull)) => Ok(Some(Given::Opened(pull))),
            Ok(CreateOutcome::Refused(CreateRefusal::Head)) => Err(Refusal::NoCommits),
            Ok(CreateOutcome::Refused(CreateRefusal::Base)) => Ok(None),
            Ok(CreateOutcome::Refused(CreateRefusal::Neither)) => {
                self.open_or_compare(base).map(Some)
            }
            Err(error) => Err(Refusal::PullRequests(error)),
        }
    }

    /// GitHub's pull requests of the linked repository that `query` selects.
    fn pull_requests(&self, query: &HeadPullRequests) -> Result<Vec<PullRequest>, Refusal> {
        match self
            .github
            .list_by_head(self.token, &self.plan.repository, query)
        {
            Ok(pulls) => Ok(pulls),
            Err(error) => Err(Refusal::PullRequests(error)),
        }
    }

    /// The base of the start branch's merged pull request with the highest
    /// number whose head and base are in the linked repository, when that base
    /// is another branch.
    fn merged_base(&self) -> Result<Option<String>, Refusal> {
        let query = HeadPullRequests {
            state: State::Closed,
            head: self.plan.start_branch.clone(),
            base: None,
        };
        let linked = |side: &Ref| {
            side.repo
                .as_ref()
                .is_some_and(|repo| repo.id == self.plan.github_id)
        };
        let merged = self
            .pull_requests(&query)?
            .into_iter()
            .filter(|pull| pull.merged && linked(&pull.head) && linked(&pull.base))
            .max_by_key(|pull| pull.number);
        Ok(merged
            .map(|pull| pull.base.name)
            .filter(|base| *base != self.plan.start_branch))
    }

    /// After a refusal that names neither branch: the open pull request of
    /// the agent branch into `base`, or else GitHub's compare of `base` with
    /// the agent branch, which explains the refusal only when the branch has
    /// no commit that `base` lacks.
    fn open_or_compare(&self, base: &str) -> Result<Given, Refusal> {
        let query = HeadPullRequests {
            state: State::Open,
            head: self.plan.head.clone(),
            base: Some(base.to_owned()),
        };
        let open = self
            .pull_requests(&query)?
            .into_iter()
            .max_by_key(|pull| pull.number);
        if let Some(pull) = open {
            return Ok(Given::AlreadyOpen(pull));
        }
        let compared =
            self.github
                .ahead_by(self.token, &self.plan.repository, base, &self.plan.head);
        Err(match compared {
            Ok(0) => Refusal::NoCommits,
            Ok(_) => Refusal::Unexplained,
            Err(error) => Refusal::Compare(error),
        })
    }
}
