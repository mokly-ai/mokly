//! Reference, filters and pagination for the thread list.

use mkc_domain::entry_path::EntryPath;
use mkc_mokly_contract::index_values::{ColorScheme, Viewport};
use serde::Deserialize;
use utoipa::{IntoParams, ToSchema};

use crate::agent_sessions::view_sandbox::ViewSandboxReference;
use crate::error::{ApiError, Result};
use crate::openapi::parameters::page_limit;

/// The reference and optional filters of the thread list.
#[derive(Debug, Default, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[into_params(parameter_in = Query)]
pub struct CommentThreadQuery {
    /// Branch name of at most 2048 UTF-8 bytes, with no control characters.
    /// Supply exactly one of this and `pullRequest`.
    #[param(nullable = false, min_length = 1, max_length = 2048)]
    pub branch: Option<String>,
    /// Pull request number. Supply exactly one of this and `branch`.
    #[param(nullable = false, minimum = 1)]
    pub pull_request: Option<i64>,
    /// Filter to one screen by its entry path.
    pub screen_path: Option<EntryPath>,
    /// Filter by the thread's state. Defaults to all states.
    #[param(inline)]
    pub state: Option<CommentThreadStateFilter>,
    /// Filter by the anchor's viewport.
    #[param(inline)]
    pub viewport: Option<Viewport>,
    /// Filter by the anchor's color scheme.
    #[param(inline)]
    pub scheme: Option<ColorScheme>,
    /// Pass the previous page's next cursor unchanged.
    pub cursor: Option<String>,
    /// Maximum number of threads to return. Defaults to 50.
    #[param(schema_with = page_limit)]
    pub limit: Option<i64>,
}

/// The state filter for a thread list.
#[derive(Clone, Copy, Debug, Deserialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(default = "all")]
pub enum CommentThreadStateFilter {
    /// Open threads.
    Open,
    /// Resolved threads.
    Resolved,
    /// Threads of either state.
    All,
}

impl CommentThreadQuery {
    /// Check the page size and return the single validated reference. The cursor is opaque.
    pub fn validate(&self) -> Result<ViewSandboxReference> {
        if self.limit.is_some_and(|limit| !(1..=100).contains(&limit)) {
            return Err(ApiError::ValidationFailed);
        }
        match (&self.branch, self.pull_request) {
            (Some(name), None)
                if !name.is_empty()
                    && name.len() <= 2048
                    && !name.chars().any(char::is_control) =>
            {
                Ok(ViewSandboxReference::Branch { name: name.clone() })
            }
            (None, Some(number)) if number > 0 => Ok(ViewSandboxReference::PullRequest { number }),
            _ => Err(ApiError::ValidationFailed),
        }
    }
}

#[cfg(test)]
#[path = "_tests_/query_tests.rs"]
mod query_tests;
