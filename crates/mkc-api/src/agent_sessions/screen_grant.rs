//! Issue a screen grant to a project member for a branch of that project.

use std::fmt;

use mkc_store_interface::screen_grants::ScreenGrant;
use mkc_store_interface::store::Queries;
use serde::Serialize;
use utoipa::ToSchema;

use crate::error::{ApiError, ApiErrorResultExt, Result};

use super::service::ProjectMember;

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = ScreenGrant)]
pub(crate) struct ScreenGrantView {
    /// One-use secret valid for sixty seconds.
    #[schema(pattern = "^[a-f0-9]{64}$")]
    grant: String,
    /// Grant exchange URL on the branch's session host.
    #[schema(format = "uri")]
    exchange_url: String,
    /// Root URL of the branch's session host.
    #[schema(format = "uri")]
    screens_url: String,
}

impl ScreenGrantView {
    pub(super) fn new(grant: String, origin: String) -> Self {
        Self {
            grant,
            exchange_url: format!("{origin}/_access"),
            screens_url: format!("{origin}/"),
        }
    }
}

impl fmt::Debug for ScreenGrantView {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ScreenGrantView")
            .finish_non_exhaustive()
    }
}

impl ProjectMember<'_> {
    pub(super) fn insert_screen_grant(
        &self,
        queries: &mut dyn Queries,
        grant: &ScreenGrant,
    ) -> Result<()> {
        queries
            .agent_branch(self.project().id, grant.branch_id)
            .context("read screen grant branch")?
            .ok_or(ApiError::NotFound)?;
        queries
            .insert_screen_grant(grant)
            .context("store one-use screen grant")
    }
}
