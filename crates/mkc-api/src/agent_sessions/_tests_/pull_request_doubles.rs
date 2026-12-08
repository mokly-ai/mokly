//! Doubles of GitHub and of the token source of Open pull request.

use std::mem;
use std::result;
use std::sync::{Arc, Mutex};

use mkc_config::github::GitHubSettings;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::Error;
use mkc_github_interface::pull_requests::{
    NewPullRequest, PullRequest, Ref, RefRepository, State, UserPullRequests, UserPullRequestsMock,
};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::error::Result;
use crate::github_providers::{GitHubProviderFactory, GitHubProviders};
use crate::github_token_source::{GitHubTokenError, GitHubTokenSource, GitHubTokenSourceMock};

type TokenAnswer = Box<dyn Fn(Uuid) -> result::Result<Secret, GitHubTokenError> + Send + Sync>;
type GitHubAnswer =
    Box<dyn Fn(&NewPullRequest) -> result::Result<PullRequest, Error> + Send + Sync>;

/// The token source and GitHub. Each answers as the test scripts it, and
/// keeps what it was asked. Without a script, the token source fails and
/// GitHub reports an outage, so an unexpected call changes the answer.
#[derive(Default)]
pub(super) struct Doubles {
    token: Mutex<Option<TokenAnswer>>,
    github: Mutex<Option<GitHubAnswer>>,
    asked: Mutex<Vec<Uuid>>,
    sent: Mutex<Vec<(String, String, NewPullRequest)>>,
}

impl Doubles {
    pub(super) fn token(
        &self,
        answer: impl Fn(Uuid) -> result::Result<Secret, GitHubTokenError> + Send + Sync + 'static,
    ) {
        *self.token.lock().unwrap() = Some(Box::new(answer));
    }

    pub(super) fn github(
        &self,
        answer: impl Fn(&NewPullRequest) -> result::Result<PullRequest, Error> + Send + Sync + 'static,
    ) {
        *self.github.lock().unwrap() = Some(Box::new(answer));
    }

    /// The grants of the token requests since the last call.
    pub(super) fn asked(&self) -> Vec<Uuid> {
        mem::take(&mut self.asked.lock().unwrap())
    }

    /// The token, the repository and the request of each GitHub call since
    /// the last call.
    pub(super) fn sent(&self) -> Vec<(String, String, NewPullRequest)> {
        mem::take(&mut self.sent.lock().unwrap())
    }
}

/// GitHub's answer to a create: pull request `number` from the request's
/// head into its base, in GitHub repository 43.
pub(super) fn opened(
    number: i64,
) -> impl Fn(&NewPullRequest) -> result::Result<PullRequest, Error> {
    move |request| {
        let side = |name: &str, sha: &str| Ref {
            name: name.into(),
            sha: sha.repeat(40),
            repo: Some(RefRepository { id: 43 }),
        };
        Ok(PullRequest {
            number,
            title: request.title.clone(),
            author: Some("editor-2".into()),
            state: State::Open,
            merged: false,
            head: side(&request.head, "a"),
            base: side(&request.base, "b"),
        })
    }
}

/// GitHub providers whose only working provider is the pull request create.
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
    Arc::new(
        Unimock::new(
            UserPullRequestsMock::create
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(
                    move |_, token: &Secret, repository: &str, request: &NewPullRequest| {
                        doubles.sent.lock().unwrap().push((
                            token.expose().to_owned(),
                            repository.to_owned(),
                            request.clone(),
                        ));
                        match doubles.github.lock().unwrap().as_ref() {
                            Some(answer) => answer(request),
                            None => Err(Error::Unavailable),
                        }
                    },
                )),
        )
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
