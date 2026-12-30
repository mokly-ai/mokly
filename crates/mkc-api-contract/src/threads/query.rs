//! Filter and pagination of the thread list.

use serde::Deserialize;
use utoipa::{IntoParams, ToSchema};

use crate::error::{ApiError, Result};
use crate::openapi::parameters::page_limit;

/// The state filter and the page of the thread list.
#[derive(Debug, Default, Deserialize, IntoParams)]
#[serde(deny_unknown_fields)]
#[into_params(parameter_in = Query)]
pub struct ThreadQuery {
    /// Filter by the archive. Defaults to the active threads.
    #[param(inline)]
    pub state: Option<ThreadStateFilter>,
    /// Pass the previous page's next cursor unchanged.
    pub cursor: Option<String>,
    /// Maximum number of threads to return. Defaults to 50.
    #[param(schema_with = page_limit)]
    pub limit: Option<i64>,
}

/// The state filter of the thread list.
#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq, Eq, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(default = "active")]
pub enum ThreadStateFilter {
    /// Threads that no person archived.
    #[default]
    Active,
    /// Archived threads.
    Archived,
    /// Threads of either state.
    All,
}

impl ThreadQuery {
    /// Check the page size. The cursor is opaque.
    pub fn validate(&self) -> Result<()> {
        if self.limit.is_some_and(|limit| !(1..=100).contains(&limit)) {
            return Err(ApiError::ValidationFailed);
        }
        Ok(())
    }
}
