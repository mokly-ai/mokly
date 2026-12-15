//! One row of the Start from list of the New branch dialog.

use chrono::{DateTime, Utc};
use serde::Serialize;
use utoipa::ToSchema;

/// One branch from which a member can start an agent branch.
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
}
