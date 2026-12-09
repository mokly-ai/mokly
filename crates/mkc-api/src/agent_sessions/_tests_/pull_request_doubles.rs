//! Doubles of GitHub and of the token source of Open pull request.

use std::mem;
use std::result;
use std::sync::{Arc, Mutex};

use mkc_config::github::GitHubSettings;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::Error;
use mkc_github_interface::pull_requests::{
    CreateOutcome, HeadPullRequests, NewPullRequest, PullRequest, Ref, RefRepository, State,
    UserPullRequests, UserPullRequestsMock,
};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::error::Result;
use crate::github_providers::{GitHubProviderFactory, GitHubProviders};
use crate::github_token_source::{GitHubTokenError, GitHubTokenSource, GitHubTokenSourceMock};

type TokenAnswer = Box<dyn Fn(Uuid) -> result::Result<Secret, GitHubTokenError> + Send + Sync>;
type CreateAnswer =
    Box<dyn Fn(&NewPullRequest) -> result::Result<CreateOutcome, Error> + Send + Sync>;
type ListAnswer =
    Box<dyn Fn(&HeadPullRequests) -> result::Result<Vec<PullRequest>, Error> + Send + Sync>;
type CompareAnswer = Box<dyn Fn(&str) -> result::Result<u64, Error> + Send + Sync>;

/// One GitHub call of the route.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) enum Call {
    /// A create of the pull request.
    Create(NewPullRequest),
    /// A read of the pull requests of one head.
    List(HeadPullRequests),
    /// A read of GitHub's compare of `base` with `head`.
    Compare { base: String, head: String },
}

/// The token source and GitHub. Each answers as the test scripts it, and
/// keeps what it was asked. Without a script, the token source fails and
/// GitHub reports an outage, so an unexpected call changes the answer.
#[derive(Default)]
pub(super) struct Doubles {
    token: Mutex<Option<TokenAnswer>>,
    github: Mutex<Option<CreateAnswer>>,
    lists: Mutex<Option<ListAnswer>>,
    compare: Mutex<Option<CompareAnswer>>,
    asked: Mutex<Vec<Uuid>>,
    sent: Mutex<Vec<(String, String, Call)>>,
}

impl Doubles {
    pub(super) fn token(
        &self,
        answer: impl Fn(Uuid) -> result::Result<Secret, GitHubTokenError> + Send + Sync + 'static,
    ) {
        *self.token.lock().unwrap() = Some(Box::new(answer));
    }

    /// Script GitHub's answer to each create.
    pub(super) fn github(
        &self,
        answer: impl Fn(&NewPullRequest) -> result::Result<CreateOutcome, Error> + Send + Sync + 'static,
    ) {
        *self.github.lock().unwrap() = Some(Box::new(answer));
    }

    /// Script GitHub's answer to each read of the pull requests of one head.
    pub(super) fn lists(
        &self,
        answer: impl Fn(&HeadPullRequests) -> result::Result<Vec<PullRequest>, Error>
        + Send
        + Sync
        + 'static,
    ) {
        *self.lists.lock().unwrap() = Some(Box::new(answer));
    }

    /// Script GitHub's `ahead_by` of each compare, by the compare's base.
    pub(super) fn compare(
        &self,
        answer: impl Fn(&str) -> result::Result<u64, Error> + Send + Sync + 'static,
    ) {
        *self.compare.lock().unwrap() = Some(Box::new(answer));
    }

    /// The grants of the token requests since the last call.
    pub(super) fn asked(&self) -> Vec<Uuid> {
        mem::take(&mut self.asked.lock().unwrap())
    }

    /// The token, the repository and the call of each GitHub call since the
    /// last call, in order.
    pub(super) fn sent(&self) -> Vec<(String, String, Call)> {
        mem::take(&mut self.sent.lock().unwrap())
    }

    /// The GitHub calls since the last call, in order, without the token and
    /// the repository.
    pub(super) fn calls(&self) -> Vec<Call> {
        self.sent().into_iter().map(|(_, _, call)| call).collect()
    }

    fn record(&self, token: &Secret, repository: &str, call: Call) {
        self.sent
            .lock()
            .unwrap()
            .push((token.expose().to_owned(), repository.to_owned(), call));
    }
}

/// Pull request `number` of GitHub repository 43 from `head` into `base`,
/// open and not merged.
pub(super) fn pull(number: i64, head: &str, base: &str) -> PullRequest {
    let side = |name: &str, sha: &str| Ref {
        name: name.into(),
        sha: sha.repeat(40),
        repo: Some(RefRepository { id: 43 }),
    };
    PullRequest {
        number,
        title: "First message".into(),
        author: Some("editor-2".into()),
        state: State::Open,
        merged: false,
        head: side(head, "a"),
        base: side(base, "b"),
    }
}

/// GitHub's answer to a create: pull request `number` from the request's
/// head into its base, in GitHub repository 43.
pub(super) fn opened(
    number: i64,
) -> impl Fn(&NewPullRequest) -> result::Result<CreateOutcome, Error> {
    move |request| {
        let mut opened = pull(number, &request.head, &request.base);
        opened.title.clone_from(&request.title);
        Ok(CreateOutcome::Opened(opened))
    }
}

/// GitHub providers whose only working provider is the pull request calls.
pub(super) struct DoubleProviders(pub(super) Arc<Doubles>);

impl GitHubProviderFactory for DoubleProviders {
    fn create(&self, _: &GitHubSettings, _: &str) -> Result<GitHubProviders> {
        Ok(GitHubProviders {
            identities: Arc::new(Unimock::new(())),
            repositories: Arc::new(Unimock::new(())),
            pull_requests: Arc::new(Unimock::new(())),
            user_pull_requests: user_pull_requests(self.0.clone()),
            checks: Arc::new(Unimock::new(())),
            tokens: Arc::new(Unimock::new(())),
            verifier: Arc::new(Unimock::new(())),
            user_tokens: Arc::new(Unimock::new(())),
        })
    }
}

fn user_pull_requests(doubles: Arc<Doubles>) -> Arc<dyn UserPullRequests> {
    let (lists, compares) = (doubles.clone(), doubles.clone());
    Arc::new(
        Unimock::new((
            UserPullRequestsMock::create
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(
                    move |_, token: &Secret, repository: &str, request: &NewPullRequest| {
                        doubles.record(token, repository, Call::Create(request.clone()));
                        match doubles.github.lock().unwrap().as_ref() {
                            Some(answer) => answer(request),
                            None => Err(Error::Unavailable),
                        }
                    },
                )),
            UserPullRequestsMock::list_by_head
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(
                    move |_, token: &Secret, repository: &str, query: &HeadPullRequests| {
                        lists.record(token, repository, Call::List(query.clone()));
                        match lists.lists.lock().unwrap().as_ref() {
                            Some(answer) => answer(query),
                            None => Err(Error::Unavailable),
                        }
                    },
                )),
            UserPullRequestsMock::ahead_by
                .each_call(matching!(_, _, _, _))
                .answers_arc(Arc::new(
                    move |_, token: &Secret, repository: &str, base: &str, head: &str| {
                        let call = Call::Compare {
                            base: base.into(),
                            head: head.into(),
                        };
                        compares.record(token, repository, call);
                        match compares.compare.lock().unwrap().as_ref() {
                            Some(answer) => answer(base),
                            None => Err(Error::Unavailable),
                        }
                    },
                )),
        ))
        .no_verify_in_drop(),
    )
}

/// The token source that answers as `doubles` scripts it.
pub(super) fn token_source(doubles: Arc<Doubles>) -> Arc<dyn GitHubTokenSource> {
    Arc::new(
        Unimock::new(
            GitHubTokenSourceMock::github_token
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, grant: Uuid| {
                    doubles.asked.lock().unwrap().push(grant);
                    match doubles.token.lock().unwrap().as_ref() {
                        Some(answer) => answer(grant),
                        None => Err(GitHubTokenError::internal_message("no scripted token")),
                    }
                })),
        )
        .no_verify_in_drop(),
    )
}
