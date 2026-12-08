//! The stored observation of a pull request that GitHub described.

use chrono::{DateTime, Utc};
use mkc_domain::ids::RepositoryId;
use mkc_github_interface::pull_requests::{PullRequest, State};
use mkc_store_interface::github_refs;

/// The record of `pull` in `repository`, observed at `updated_at`.
///
/// Take `updated_at` before the provider request, so that a later
/// observation of the same pull request always wins.
pub(crate) fn record(
    repository: RepositoryId,
    pull: PullRequest,
    updated_at: DateTime<Utc>,
) -> github_refs::PullRequest {
    github_refs::PullRequest {
        repository_id: repository,
        number: pull.number,
        title: pull.title,
        author: pull.author,
        open: pull.state == State::Open,
        merged: pull.merged,
        head_ref: pull.head.name,
        head_sha: pull.head.sha,
        base_ref: pull.base.name,
        base_sha: pull.base.sha,
        head_repository_id: pull.head.repo.map(|repo| repo.id),
        base_repository_id: pull.base.repo.map(|repo| repo.id),
        updated_at,
    }
}
