//! The workspace identity columns that several operator rows embed.

use diesel::prelude::*;
use diesel::sql_types::Text;
use mkc_store_interface::error::{ErrorResultExt, Result};
use mkc_store_interface::operator::WorkspaceSummary;
use uuid::Uuid;

/// The `id`, `name`, `slug` and `plan` columns of one organization.
#[derive(QueryableByName)]
pub(super) struct Row {
    #[diesel(sql_type = diesel::sql_types::Uuid)]
    id: Uuid,
    #[diesel(sql_type = Text)]
    name: String,
    #[diesel(sql_type = Text)]
    slug: String,
    #[diesel(sql_type = Text)]
    plan: String,
}

impl Row {
    /// Decode the stored slug and plan.
    pub(super) fn dto(self) -> Result<WorkspaceSummary> {
        Ok(WorkspaceSummary {
            id: self.id.into(),
            name: self.name,
            slug: self
                .slug
                .parse()
                .context("decode operator workspace slug")?,
            plan: self
                .plan
                .parse()
                .context("decode operator workspace plan")?,
        })
    }
}
