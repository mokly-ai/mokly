//! One row of the Start from list and of the Change branch list.

use chrono::{DateTime, Utc};
use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

/// One branch from which a member can start a thread.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = StartBranch)]
pub struct StartBranchView {
    /// The branch name.
    pub name: String,
    /// Whether the branch is the default branch of the linked repository.
    pub default: bool,
    /// The committer date of the branch's head commit, or null when the API
    /// holds no date for it.
    #[schema(required, format = DateTime)]
    pub committed_at: Option<DateTime<Utc>>,
    /// The thread of the branch, archived threads included, or null.
    #[schema(required)]
    pub thread: Option<BranchThread>,
}

/// The thread that a listed branch has.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct BranchThread {
    /// The thread's UUID.
    pub id: Uuid,
    /// The thread's title.
    pub title: String,
}
