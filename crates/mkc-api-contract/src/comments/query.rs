//! Filters and pagination for the threads in a publication's scope.

use mkc_domain::entry_path::EntryPath;
use mkc_mokly_contract::index_values::{ColorScheme, Viewport};
use serde::Deserialize;
use utoipa::{IntoParams, ToSchema};

use crate::error::{ApiError, Result};
use crate::openapi::parameters::page_limit;

/// The optional filters of the thread list.
#[derive(Debug, Default, Deserialize, IntoParams)]
#[serde(rename_all = "camelCase")]
#[into_params(parameter_in = Query)]
pub struct ThreadQuery {
    /// Filter to one screen by its entry path.
    pub screen_path: Option<EntryPath>,
    /// Filter by the thread's state. Defaults to all states.
    #[param(inline)]
    pub state: Option<ThreadStateFilter>,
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
pub enum ThreadStateFilter {
    /// Open threads.
    Open,
    /// Resolved threads.
    Resolved,
    /// Threads of either state.
    All,
}

impl ThreadQuery {
    /// Check the page size. The cursor is opaque to the contract.
    pub fn validate(&self) -> Result<()> {
        if self.limit.is_some_and(|limit| !(1..=100).contains(&limit)) {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/query_tests.rs"]
mod query_tests;
