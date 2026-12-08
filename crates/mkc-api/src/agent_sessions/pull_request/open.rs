//! The async part of Open pull request: the token, then GitHub and the store.

use mkc_auth::runtime::Runtime;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::pull_requests::{NewPullRequest, UserPullRequests};
use mkc_store_interface::store::Store;
use tokio::task;
use uuid::Uuid;

use crate::agent_sessions::views::AgentBranchPullRequestView;
use crate::api_transaction;
use crate::error::{ApiErrorResultExt, Result};
use crate::github::pull_observation;

use super::refusal::Refusal;
use super::service::{AgentPullRequestService, PullRequestPlan};

impl AgentPullRequestService {
    /// Wait for a fresh token of the plan's grant outside the blocking pool,
    /// then open and store the pull request on a blocking task.
    pub(super) async fn open_with_token(
        &self,
        plan: PullRequestPlan,
    ) -> Result<AgentBranchPullRequestView> {
        let token = match self.tokens.github_token(plan.grant).await {
            Ok(token) => token,
            Err(error) => {
                tracing::warn!(?error, "the GitHub token source gave no token");
                let store = self.store.clone();
                let refusal =
                    task::spawn_blocking(move || grant_refusal(store.as_ref(), plan.grant))
                        .await
                        .context("read a kept grant after a token failure")??;
                return Err(refusal.into());
            }
        };
        let store = self.store.clone();
        let runtime = self.runtime.clone();
        let github = self.github.clone();
        task::spawn_blocking(move || {
            open(
                store.as_ref(),
                runtime.as_ref(),
                github.as_ref(),
                &plan,
                &token,
            )
        })
        .await
        .context("open an agent branch pull request")?
    }
}

/// The refusal after a token failure: only a new sign-in helps when the
/// grant is gone or marked refused, else the source may give a token later.
fn grant_refusal(store: &dyn Store, grant: Uuid) -> Result<Refusal> {
    api_transaction::run(
        store,
        true,
        "read a kept grant after a token failure",
        |queries| {
            let usable = queries
                .github_token(grant)
                .context("read a kept GitHub grant")?
                .is_some_and(|stored| !stored.refused);
            Ok(if usable {
                Refusal::TokenUnavailable
            } else {
                Refusal::SignIn
            })
        },
    )
}

/// Open the plan's pull request with `token`, and store GitHub's answer as
/// an observation that GitHub's later events can replace.
///
/// A failed store still answers the pull request, because GitHub opened it;
/// the `pull_request` event then stores it.
fn open(
    store: &dyn Store,
    runtime: &dyn Runtime,
    github: &dyn UserPullRequests,
    plan: &PullRequestPlan,
    token: &Secret,
) -> Result<AgentBranchPullRequestView> {
    let observed_at = runtime.now();
    let request = NewPullRequest {
        title: plan.title.clone(),
        head: plan.head.clone(),
        base: plan.base.clone(),
        draft: false,
    };
    let pull = match github.create(token, &plan.repository, &request) {
        Ok(pull) => pull,
        Err(error) => {
            tracing::warn!(?error, "GitHub refused an agent branch pull request");
            return Err(Refusal::from(error).into());
        }
    };
    let record = pull_observation::record(plan.repository_id, pull, observed_at);
    let view = AgentBranchPullRequestView::new(
        &plan.repository,
        record.number,
        record.open,
        record.merged,
    );
    let stored = api_transaction::run(store, false, "store an opened pull request", |queries| {
        queries
            .save_github_pull_request(&record)
            .context("store an opened pull request")
    });
    if let Err(error) = stored {
        tracing::warn!(?error, "an opened pull request waits for GitHub's event");
    }
    Ok(view)
}
